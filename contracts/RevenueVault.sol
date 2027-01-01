// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64, externalEuint64,ebool} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";

contract RevenueVault is ZamaMultiChainConfig {
    address public owner;
    IERC7984 public token;
    euint64 private total;
    mapping(address => bool) public hasPaid;
    uint256 public payerCount;
    mapping(address => ebool) private result;

       constructor(address tokenAddress) {
        owner = msg.sender;
        token = IERC7984(tokenAddress);
        total = FHE.asEuint64(0);
        FHE.allowThis(total);
    }

function pay(externalEuint64 encryptedAmount, bytes calldata inputProof) external {
            euint64 amount = FHE.fromExternal(encryptedAmount, inputProof);
        FHE.allowTransient(amount, address(token));
        euint64 moved = token.confidentialTransferFrom(msg.sender, address(this), amount);

        total = FHE.add(total, moved);
    FHE.allowThis(total);
    FHE.allow(total, owner);

    if(!hasPaid[msg.sender]) {
        hasPaid[msg.sender] = true;
        payerCount += 1;
    }

}

function getTotal() external view returns (euint64) {
    return total;
}


}