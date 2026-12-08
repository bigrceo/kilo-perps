// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {MessageHashUtils} from "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";
import {KiloPerps} from "../src/KiloPerps.sol";

contract USDC is ERC20 { constructor() ERC20("USDC","USDC") {} function decimals() public pure override returns (uint8){return 6;} function mint(address a,uint256 v) external {_mint(a,v);} }

contract KiloTest is Test {
    USDC usdc; KiloPerps k; uint256 okey = 0xA11CE; address oracle; address fee = address(0xFEE); address lp = address(0x11); address al = address(0x22);
    bytes8 constant BTC = bytes8("BTC");
    function setUp() public {
        vm.warp(1_800_000_000);
        oracle = vm.addr(okey); usdc = new USDC(); k = new KiloPerps(IERC20(address(usdc)), oracle, fee);
        k.list(BTC, true);
        usdc.mint(lp, 100_000e6); usdc.mint(al, 10_000e6);
        vm.prank(lp); usdc.approve(address(k), type(uint256).max);
        vm.prank(al); usdc.approve(address(k), type(uint256).max);
        vm.prank(lp); k.supply(100_000e6);
    }
    function sig(bytes8 m, uint256 px, uint256 ts) internal view returns (bytes memory) { return sigWith(okey, m, px, ts); }
    function sigWith(uint256 key, bytes8 m, uint256 px, uint256 ts) internal view returns (bytes memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, MessageHashUtils.toEthSignedMessageHash(keccak256(abi.encode(block.chainid, address(k), m, px, ts))));
        return abi.encodePacked(r, s, v);
    }
    function _open(bool long, uint256 margin, uint32 lev, uint256 px) internal returns (uint256) {
        vm.prank(al); return k.open(BTC, long, margin, lev, px, block.timestamp, sig(BTC, px, block.timestamp));
    }
    function testOpenTakesFee() public {
        uint256 id = _open(true, 100e6, 1000, 50_000e8); // notional 100k, fee 4bps = 40
        (, , , bool op, uint32 lev, , uint128 m, uint128 e) = k.positions(id);
        assertTrue(op); assertEq(lev, 1000); assertEq(m, 60e6); assertEq(e, 50_000e8);
        assertEq(usdc.balanceOf(fee), 12e6); // 30% of the fee
        assertEq(k.marginHeld(), 60e6); assertEq(k.reserved(), 600e6);
        assertEq(k.vaultAssets(), 100_000e6 + 28e6);
    }
    function testWinLong() public {
        uint256 id = _open(true, 100e6, 100, 50_000e8); // fee 4, margin 96, notional 9,600
        uint256 b = usdc.balanceOf(al);
        vm.warp(block.timestamp + 60);
        vm.prank(al); k.close(id, 50_500e8, block.timestamp, sig(BTC, 50_500e8, block.timestamp)); // +1% => +96
        // gross 192, close fee 9600*4bps = 3.84
        assertEq(usdc.balanceOf(al) - b, 192e6 - 3_840_000);
        assertEq(k.marginHeld(), 0); assertEq(k.reserved(), 0);
    }
    function testWinShortAndCap() public {
        uint256 id = _open(false, 10e6, 1000, 50_000e8); // fee 4, margin 6, notional 6,000
        vm.prank(al); k.close(id, 45_000e8, block.timestamp, sig(BTC, 45_000e8, block.timestamp)); // -10% => +600, cap 60
        (, , , bool op, , , , ) = k.positions(id); assertFalse(op);
        // gross 66, fee 2.4
        assertEq(usdc.balanceOf(al), 10_000e6 - 10e6 + 66e6 - 2_400_000);
    }
    function testLossNeverExceedsMargin() public {
        uint256 id = _open(true, 100e6, 1000, 50_000e8);
        uint256 b = usdc.balanceOf(al);
        vm.prank(al); k.close(id, 40_000e8, block.timestamp, sig(BTC, 40_000e8, block.timestamp));
        assertEq(usdc.balanceOf(al), b); // nothing back, nothing more owed
        assertEq(k.marginHeld(), 0);
    }
    function testLiquidate() public {
        uint256 id = _open(true, 100e6, 1000, 50_000e8); // margin 60, notional 60,000, close fee 24, buffer 36 => 0.06% => 49,970
        assertEq(k.liqPrice(id), 49_970e8);
        vm.expectRevert(KiloPerps.NotLiquidatable.selector); k.liquidate(id, 49_980e8, block.timestamp, sig(BTC, 49_980e8, block.timestamp));
        k.liquidate(id, 49_970e8, block.timestamp, sig(BTC, 49_970e8, block.timestamp));
        (, , , bool op, , , , ) = k.positions(id); assertFalse(op);
        vm.expectRevert(KiloPerps.NotOpen.selector); k.liquidate(id, 49_970e8, block.timestamp, sig(BTC, 49_970e8, block.timestamp));
    }
    function testBadSigAndStale() public {
        uint256 t = block.timestamp;
        vm.prank(al); vm.expectRevert(KiloPerps.BadSig.selector); k.open(BTC, true, 10e6, 10, 50_000e8, t, sigWith(0xBAD, BTC, 50_000e8, t));
        vm.prank(al); vm.expectRevert(KiloPerps.BadSig.selector); k.open(BTC, true, 10e6, 10, 50_001e8, t, sig(BTC, 50_000e8, t));
        bytes memory s = sig(BTC, 50_000e8, t);
        vm.warp(t + 7);
        vm.prank(al); vm.expectRevert(KiloPerps.Stale.selector); k.open(BTC, true, 10e6, 10, 50_000e8, t, s);
        vm.prank(al); vm.expectRevert(KiloPerps.NotListed.selector); k.open(bytes8("DOGE"), true, 10e6, 10, 1e8, block.timestamp, sig(bytes8("DOGE"), 1e8, block.timestamp));
    }
    function testLimits() public {
        vm.prank(al); vm.expectRevert(KiloPerps.BadLeverage.selector); k.open(BTC, true, 10e6, 1001, 50_000e8, block.timestamp, sig(BTC, 50_000e8, block.timestamp));
        vm.prank(al); vm.expectRevert(KiloPerps.BadMargin.selector); k.open(BTC, true, 501e6, 10, 50_000e8, block.timestamp, sig(BTC, 50_000e8, block.timestamp));
        vm.prank(al); vm.expectRevert(KiloPerps.BadMargin.selector); k.open(BTC, true, 5e5, 10, 50_000e8, block.timestamp, sig(BTC, 50_000e8, block.timestamp));
    }
    function testVaultFull() public {
        // exposure cap 30% of ~100k = 30k of profit caps => 3,000 of margin in total
        for (uint256 i; i < 6; i++) _open(true, 500e6, 10, 50_000e8);
        assertLt(k.room(), 500e6);
        vm.prank(al); vm.expectRevert(KiloPerps.VaultFull.selector); k.open(BTC, true, 500e6, 10, 50_000e8, block.timestamp, sig(BTC, 50_000e8, block.timestamp));
    }
    function testNotOwnerCannotClose() public {
        uint256 id = _open(true, 10e6, 10, 50_000e8);
        vm.prank(lp); vm.expectRevert(KiloPerps.NotOwner.selector); k.close(id, 50_000e8, block.timestamp, sig(BTC, 50_000e8, block.timestamp));
    }
    function testLpEarnsLossesAndExitsAfterDelay() public {
        uint256 id = _open(true, 100e6, 1000, 50_000e8);
        k.liquidate(id, 49_000e8, block.timestamp, sig(BTC, 49_000e8, block.timestamp));
        assertEq(k.vaultAssets(), 100_000e6 + 88e6); // 100 in, 12 to protocol
        assertGt(k.sharePrice(), 1e18);
        vm.startPrank(lp);
        k.requestExit(100_000e6);
        vm.expectRevert(KiloPerps.NotReady.selector); k.redeem();
        vm.warp(block.timestamp + 1 hours);
        k.redeem(); vm.stopPrank();
        assertEq(usdc.balanceOf(lp), 100_088e6); assertEq(k.totalSupply(), 0);
    }
    function testLpCannotLeaveUnderOpenExposure() public {
        for (uint256 i; i < 5; i++) _open(true, 500e6, 10, 50_000e8);
        vm.startPrank(lp); k.requestExit(90_000e6); vm.warp(block.timestamp + 1 hours);
        vm.expectRevert(KiloPerps.Locked.selector); k.redeem(); vm.stopPrank();
    }
    function testFuzzVaultAlwaysPays(uint256 px, bool long, uint32 lev, uint256 margin) public {
        px = bound(px, 1_000e8, 500_000e8); lev = uint32(bound(lev, 1, 1000)); margin = bound(margin, 1e6, 500e6);
        if (margin * lev * 4 / 10_000 >= margin) return;
        uint256 id = _open(long, margin, lev, 50_000e8);
        uint256 before = usdc.balanceOf(address(k));
        vm.prank(al); k.close(id, px, block.timestamp, sig(BTC, px, block.timestamp));
        assertEq(k.marginHeld(), 0); assertEq(k.reserved(), 0);
        assertLe(before - usdc.balanceOf(address(k)), uint256(margin) * 11); // margin + 10x cap at most
        assertGe(k.vaultAssets(), 100_000e6 - margin * 10);
    }
}
