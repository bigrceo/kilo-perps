// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {MessageHashUtils} from "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";

/// @title KiloPerps — up to 1000x perps on Hyperliquid marks, against one USDC house vault, on Elysium.
/// Traders post USDC margin and open long/short at a price signed by the oracle key (the Hyperliquid
/// mid, valid for a few seconds). The house vault is the only counterparty: trader losses stay in the
/// vault, trader profits are paid from it. A loss can never exceed the margin, a profit can never
/// exceed `maxProfitX` times the margin, and the sum of all possible payouts is capped to a share of
/// the vault, so the vault can always pay every open position at its cap.
/// Vault shares (kUSD) are an ERC-20: deposit USDC, earn fees and trader losses, carry trader wins.
contract KiloPerps is ERC20, ReentrancyGuard, Ownable {
    using SafeERC20 for IERC20;

    IERC20 public immutable usdc;
    address public oracle;            // signs (market, price, timestamp)
    address public feeTo;             // receives the protocol share of fees

    uint256 public constant PX = 1e8; // price decimals
    uint32 public maxLeverage = 1000;
    uint32 public feeBps = 4;         // of notional, on open and on close
    uint32 public protocolShareBps = 3000; // share of fees sent to feeTo, the rest stays in the vault
    uint32 public maxProfitX = 10;    // profit cap, as a multiple of margin
    uint32 public exposureBps = 3000; // sum of profit caps may not exceed this share of vault assets
    uint32 public maxAge = 6;         // seconds a signed price stays valid
    uint64 public withdrawDelay = 1 hours; // LP withdrawals are requested, then claimed after the delay
    uint256 public minMargin = 1e6;   // 1 USDC
    uint256 public maxMargin = 500e6;

    struct Position { address owner; bytes8 market; bool long; bool open; uint32 leverage; uint64 openedAt; uint128 margin; uint128 entry; }
    Position[] public positions;
    mapping(address => uint256[]) private _ids;
    mapping(bytes8 => bool) public listed;

    uint256 public reserved;      // sum of profit caps of open positions (USDC)
    uint256 public marginHeld;    // sum of margins of open positions (USDC)
    uint256 public volume;        // lifetime notional (USDC)
    uint256 public feesPaid;      // lifetime fees (USDC)

    struct Exit { uint128 shares; uint64 readyAt; }
    mapping(address => Exit) public exits;

    event Opened(uint256 indexed id, address indexed owner, bytes8 market, bool long, uint256 margin, uint256 leverage, uint256 entry, uint256 fee);
    event Closed(uint256 indexed id, address indexed owner, uint256 exit, int256 pnl, uint256 payout, uint256 fee, bool liquidated);
    event Supplied(address indexed lp, uint256 assets, uint256 shares);
    event ExitRequested(address indexed lp, uint256 shares, uint256 readyAt);
    event Redeemed(address indexed lp, uint256 shares, uint256 assets);

    error BadSig(); error Stale(); error NotListed(); error BadLeverage(); error BadMargin(); error VaultFull(); error NotOwner(); error NotOpen(); error NotLiquidatable(); error Zero(); error NotReady(); error Locked();

    constructor(IERC20 _usdc, address _oracle, address _feeTo) ERC20("Kilo House USD", "kUSD") Ownable(msg.sender) {
        usdc = _usdc; oracle = _oracle; feeTo = _feeTo;
    }
    function decimals() public pure override returns (uint8) { return 6; }

    // ---------- views ----------
    /// USDC that belongs to LPs: balance minus trader margins.
    function vaultAssets() public view returns (uint256) { return usdc.balanceOf(address(this)) - marginHeld; }
    function sharePrice() public view returns (uint256) { uint256 s = totalSupply(); return s == 0 ? 1e18 : vaultAssets() * 1e18 / s; }
    function positionCount() external view returns (uint256) { return positions.length; }
    function idsOf(address user) external view returns (uint256[] memory) { return _ids[user]; }
    /// Largest margin a new position can post right now.
    function room() public view returns (uint256) {
        uint256 cap = vaultAssets() * exposureBps / 10_000;
        if (cap <= reserved) return 0;
        uint256 r = (cap - reserved) / maxProfitX;
        return r > maxMargin ? maxMargin : r;
    }
    /// Price at which the position has lost its whole margin (after the close fee).
    function liqPrice(uint256 id) public view returns (uint256) {
        Position memory p = positions[id];
        uint256 notional = uint256(p.margin) * p.leverage;
        uint256 fee = notional * feeBps / 10_000;
        uint256 buffer = p.margin > fee ? p.margin - fee : 0;        // loss that wipes the position
        uint256 move = uint256(p.entry) * buffer / notional;          // price distance
        return p.long ? p.entry - move : p.entry + move;
    }
    function pnlAt(uint256 id, uint256 price) public view returns (int256) {
        Position memory p = positions[id];
        int256 notional = int256(uint256(p.margin) * p.leverage);
        int256 d = int256(price) - int256(uint256(p.entry));
        return (p.long ? d : -d) * notional / int256(uint256(p.entry));
    }

    function _check(bytes8 market, uint256 price, uint256 ts, bytes calldata sig) internal view {
        if (!listed[market]) revert NotListed();
        if (block.timestamp > ts + maxAge || ts > block.timestamp + 2) revert Stale();
        bytes32 h = MessageHashUtils.toEthSignedMessageHash(keccak256(abi.encode(block.chainid, address(this), market, price, ts)));
        if (ECDSA.recover(h, sig) != oracle) revert BadSig();
    }

    // ---------- traders ----------
    function open(bytes8 market, bool long, uint256 margin, uint32 leverage, uint256 price, uint256 ts, bytes calldata sig) external nonReentrant returns (uint256 id) {
        _check(market, price, ts, sig);
        if (leverage == 0 || leverage > maxLeverage) revert BadLeverage();
        if (margin < minMargin || margin > maxMargin) revert BadMargin();
        uint256 fee = margin * leverage * feeBps / 10_000;
        if (fee >= margin) revert BadMargin(); // fee would eat the whole margin
        usdc.safeTransferFrom(msg.sender, address(this), margin);
        uint256 net = margin - fee;
        if (net > room()) revert VaultFull();
        _takeFee(fee);
        marginHeld += net; reserved += net * maxProfitX; volume += margin * leverage;
        id = positions.length;
        positions.push(Position(msg.sender, market, long, true, leverage, uint64(block.timestamp), uint128(net), uint128(price)));
        _ids[msg.sender].push(id);
        emit Opened(id, msg.sender, market, long, net, leverage, price, fee);
    }

    function close(uint256 id, uint256 price, uint256 ts, bytes calldata sig) external nonReentrant {
        Position storage p = positions[id];
        if (p.owner != msg.sender) revert NotOwner();
        if (!p.open) revert NotOpen();
        _check(p.market, price, ts, sig);
        _settle(id, price, false);
    }

    /// Anyone can liquidate a position whose loss has reached its margin at a signed price.
    function liquidate(uint256 id, uint256 price, uint256 ts, bytes calldata sig) external nonReentrant {
        Position storage p = positions[id];
        if (!p.open) revert NotOpen();
        _check(p.market, price, ts, sig);
        uint256 lp = liqPrice(id);
        if (p.long ? price > lp : price < lp) revert NotLiquidatable();
        _settle(id, price, true);
    }

    function _settle(uint256 id, uint256 price, bool liq) internal {
        Position storage p = positions[id];
        p.open = false;
        uint256 margin = p.margin;
        uint256 notional = margin * p.leverage;
        int256 pnl = pnlAt(id, price);
        int256 cap = int256(margin * maxProfitX);
        if (pnl > cap) pnl = cap;
        uint256 fee = notional * feeBps / 10_000;
        marginHeld -= margin; reserved -= margin * maxProfitX; volume += notional;
        uint256 payout;
        int256 gross = int256(margin) + pnl;
        if (gross > 0) {
            uint256 g = uint256(gross);
            if (fee > g) fee = g;
            payout = g - fee;
        } else fee = 0;
        if (fee > 0) _takeFee(fee);
        if (payout > 0) usdc.safeTransfer(p.owner, payout);
        emit Closed(id, p.owner, price, pnl, payout, fee, liq);
    }

    function _takeFee(uint256 fee) internal {
        feesPaid += fee;
        uint256 cut = fee * protocolShareBps / 10_000;
        if (cut > 0) usdc.safeTransfer(feeTo, cut); // the rest stays in the vault for LPs
    }

    // ---------- house vault ----------
    function supply(uint256 assets) external nonReentrant returns (uint256 shares) {
        if (assets == 0) revert Zero();
        uint256 s = totalSupply();
        shares = s == 0 ? assets : assets * s / vaultAssets();
        usdc.safeTransferFrom(msg.sender, address(this), assets);
        _mint(msg.sender, shares);
        emit Supplied(msg.sender, assets, shares);
    }
    /// Step 1: lock shares for the delay, so LPs cannot dodge a losing position they can see coming.
    function requestExit(uint256 shares) external {
        if (shares == 0) revert Zero();
        _transfer(msg.sender, address(this), shares);
        Exit storage e = exits[msg.sender];
        e.shares += uint128(shares); e.readyAt = uint64(block.timestamp + withdrawDelay);
        emit ExitRequested(msg.sender, shares, e.readyAt);
    }
    /// Step 2: redeem at the share price of the moment, if the vault keeps enough to cover open caps.
    function redeem() external nonReentrant returns (uint256 assets) {
        Exit memory e = exits[msg.sender];
        if (e.shares == 0) revert Zero();
        if (block.timestamp < e.readyAt) revert NotReady();
        assets = uint256(e.shares) * vaultAssets() / totalSupply();
        if ((vaultAssets() - assets) * exposureBps / 10_000 < reserved) revert Locked();
        delete exits[msg.sender];
        _burn(address(this), e.shares);
        usdc.safeTransfer(msg.sender, assets);
        emit Redeemed(msg.sender, e.shares, assets);
    }

    // ---------- owner ----------
    function list(bytes8 market, bool on) external onlyOwner { listed[market] = on; }
    function setOracle(address o) external onlyOwner { oracle = o; }
    function setFeeTo(address f) external onlyOwner { feeTo = f; }
    function setParams(uint32 _maxLev, uint32 _feeBps, uint32 _protoBps, uint32 _maxProfitX, uint32 _exposureBps, uint32 _maxAge, uint256 _minMargin, uint256 _maxMargin) external onlyOwner {
        require(_maxLev <= 1000 && _feeBps <= 9 && _protoBps <= 5000 && _maxProfitX >= 1 && _maxProfitX <= 50 && _exposureBps <= 5000 && _maxAge <= 30, "bounds");
        maxLeverage = _maxLev; feeBps = _feeBps; protocolShareBps = _protoBps; maxProfitX = _maxProfitX; exposureBps = _exposureBps; maxAge = _maxAge; minMargin = _minMargin; maxMargin = _maxMargin;
    }
}
