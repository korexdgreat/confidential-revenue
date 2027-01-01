// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64, externalEuint64, ebool} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";

contract RevenueVault is ZamaMultiChainConfig {
    address public owner;
    IERC7984 public token;
    euint64 private total;
    euint64 private payerCount;
    mapping(address => ebool) private hasPaid;
    mapping(address => ebool) private result;

    event Paid(address indexed payer);
    event ProofCreated(address indexed lender, uint64 minRevenue, uint64 minPayers);

    constructor(address tokenAddress) {
        owner = msg.sender;
        token = IERC7984(tokenAddress);
        total = FHE.asEuint64(0);
        payerCount = FHE.asEuint64(0);
        FHE.allowThis(total);
        FHE.allowThis(payerCount);
    }

    function pay(externalEuint64 encryptedAmount, bytes calldata inputProof) external {
        euint64 amount = FHE.fromExternal(encryptedAmount, inputProof);
        FHE.allowTransient(amount, address(token));
        euint64 moved = token.confidentialTransferFrom(msg.sender, address(this), amount);

        total = FHE.add(total, moved);
        FHE.allowThis(total);
        FHE.allow(total, owner);

        ebool paidSomething = FHE.gt(moved, 0);
        ebool alreadyPaid = hasPaid[msg.sender];
        if (!FHE.isInitialized(alreadyPaid)) {
            alreadyPaid = FHE.asEbool(false);
        }
        ebool isNewPayer = FHE.and(paidSomething, FHE.not(alreadyPaid));
        payerCount = FHE.add(payerCount, FHE.select(isNewPayer, FHE.asEuint64(1), FHE.asEuint64(0)));
        FHE.allowThis(payerCount);
        FHE.allow(payerCount, owner);

        hasPaid[msg.sender] = FHE.or(alreadyPaid, paidSomething);
        FHE.allowThis(hasPaid[msg.sender]);

        emit Paid(msg.sender);
    }

    function proveToLender(address lender, uint64 minRevenue, uint64 minPayers) external {
        require(msg.sender == owner, "Only owner");

        ebool enoughRevenue = FHE.ge(total, minRevenue);
        ebool enoughPayers = FHE.ge(payerCount, minPayers);
        ebool answer = FHE.and(enoughRevenue, enoughPayers);

        result[lender] = answer;
        FHE.allowThis(answer);
        FHE.allow(answer, lender);
        FHE.allow(answer, owner);

        emit ProofCreated(lender, minRevenue, minPayers);
    }

    function getTotal() external view returns (euint64) {
        return total;
    }

    function getPayerCount() external view returns (euint64) {
        return payerCount;
    }

    function getResult(address lender) external view returns (ebool) {
        return result[lender];
    }
}