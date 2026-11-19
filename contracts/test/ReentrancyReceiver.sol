// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IEscrowWithdraw {
    function withdraw() external;
}

contract ReentrancyReceiver {
    IEscrowWithdraw public immutable escrow;
    bool public attempted;

    constructor(address escrowAddress) {
        escrow = IEscrowWithdraw(escrowAddress);
    }

    function withdrawFromEscrow() external {
        escrow.withdraw();
    }

    receive() external payable {
        if (!attempted) {
            attempted = true;
            try escrow.withdraw() {} catch {}
        }
    }
}
