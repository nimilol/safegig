// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

interface IEscrow {
    function release(uint256) external;
    function approveRelease(uint256) external;
    function timeoutRelease(uint256) external;
}

/// @dev TEST ONLY. Token that re-enters the escrow on transfer to prove the guard holds.
contract ReentrantToken is ERC20 {
    address public escrow;
    uint256 public targetGig;
    bool public attack;
    bool public reentered;
    bool public reentrySucceeded;

    constructor() ERC20("Evil", "EVL") {}

    function mint(address to, uint256 amount) external { _mint(to, amount); }

    function arm(address escrow_, uint256 gigId) external {
        escrow = escrow_;
        targetGig = gigId;
        attack = true;
    }

    function _update(address from, address to, uint256 value) internal override {
        super._update(from, to, value);
        if (attack && from == escrow && !reentered) {
            reentered = true;
            try IEscrow(escrow).timeoutRelease(targetGig) { reentrySucceeded = true; } catch {}
        }
    }
}
