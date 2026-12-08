// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {KiloPerps} from "../src/KiloPerps.sol";
contract Deploy is Script {
    function run() external {
        address oracle = vm.envAddress("ORACLE"); address feeTo = vm.envAddress("FEE_TO");
        vm.startBroadcast();
        KiloPerps k = new KiloPerps(IERC20(0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65), oracle, feeTo);
        k.list(bytes8("BTC"), true); k.list(bytes8("ETH"), true); k.list(bytes8("HYPE"), true); k.list(bytes8("SOL"), true);
        console.log("KiloPerps", address(k));
        vm.stopBroadcast();
    }
}
