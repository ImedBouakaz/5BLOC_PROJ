// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IWineNFT} from "./IWineNFT.sol";

contract WineNFT is ERC721, AccessControl, IWineNFT {
    bytes32 public constant PRODUCER_ROLE = keccak256("PRODUCER_ROLE");
    bytes32 public constant CERTIFIER_ROLE = keccak256("CERTIFIER_ROLE");

    uint256 private _cooldownDuration;
    uint256 private _lockDuration;
    uint256 private _holdingLimit;

    mapping(uint256 => WineInfo) private _wines;
    mapping(uint256 => uint256) private _lockedUntil;
    mapping(address => uint256) private _holdings;

    constructor(uint256 cooldown_, uint256 lockDuration_, uint256 holdingLimit_)
        ERC721("Grand Cru", "WINE")
    {
        _cooldownDuration = cooldown_;
        _lockDuration = lockDuration_;
        _holdingLimit = holdingLimit_;
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    function mintBarrel(
        string calldata,
        uint256,
        WineType,
        uint16,
        string calldata,
        string calldata,
        string calldata
    ) external pure returns (uint256) {
        revert("Not implemented");
    }

    function certify(uint256, string calldata, string calldata) external pure {
        revert("Not implemented");
    }

    function setLocation(uint256, string calldata) external pure {
        revert("Not implemented");
    }

    function bottleBarrelToCases(uint256) external pure returns (uint256[] memory) {
        revert("Not implemented");
    }

    function bottleBarrelToBottles(uint256) external pure returns (uint256[] memory) {
        revert("Not implemented");
    }

    function groupBottles(uint256[] calldata) external pure returns (uint256) {
        revert("Not implemented");
    }

    function splitCase(uint256) external pure returns (uint256[] memory) {
        revert("Not implemented");
    }

    function proposeSwap(uint256, uint256) external pure returns (uint256) {
        revert("Not implemented");
    }

    function acceptSwap(uint256) external pure {
        revert("Not implemented");
    }

    function cancelSwap(uint256) external pure {
        revert("Not implemented");
    }

    function getWineInfo(uint256 tokenId) external view returns (WineInfo memory) {
        return _wines[tokenId];
    }

    function volumeOf(TokenType tokenType) external pure returns (uint256) {
        if (tokenType == TokenType.Fut) return 22500;
        if (tokenType == TokenType.Caisse) return 900;
        return 75;
    }

    function holdingOf(address account) external view returns (uint256) {
        return _holdings[account];
    }

    function cooldownDuration() external view returns (uint256) {
        return _cooldownDuration;
    }

    function lockDuration() external view returns (uint256) {
        return _lockDuration;
    }

    function holdingLimit() external view returns (uint256) {
        return _holdingLimit;
    }

    function lockedUntil(uint256 tokenId) external view returns (uint256) {
        return _lockedUntil[tokenId];
    }

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC721, AccessControl)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}
