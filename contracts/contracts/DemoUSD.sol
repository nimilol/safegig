// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title DemoUSD — TESTNET ONLY, NO VALUE.
/// @notice Demo stablecoin for the SafeGig hackathon demo on X Layer testnet (1952).
///         Anyone can mint up to 1,000 dUSD per call. Never deploy to mainnet.
contract DemoUSD is ERC20 {
    uint256 public constant MAX_MINT = 1_000e6;

    constructor() ERC20("SafeGig Demo USD (testnet, no value)", "dUSD") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        require(amount <= MAX_MINT, "max 1000 dUSD per mint");
        _mint(to, amount);
    }
}
