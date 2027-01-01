// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64, externalEuint64,ebool} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

contract RevenueVault is ZamaMultiChainConfig {
    address public owner;
    euint64 private total;
    mapping(address => bool) public hasPaid;
    uint256 public payerCount;
    mapping(address => ebool) private result;

    constructor() {
        owner = msg.sender;
        total = FHE.asEuint64(0);
        FHE.allowThis(total);
    }
}