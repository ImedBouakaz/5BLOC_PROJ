// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IWineNFT} from "./IWineNFT.sol";

contract WineNFT is ERC721, AccessControl, IWineNFT {
    bytes32 public constant PRODUCER_ROLE = keccak256("PRODUCER_ROLE");
    bytes32 public constant CERTIFIER_ROLE = keccak256("CERTIFIER_ROLE");

    // Volumes en centilitres
    uint256 private constant BARREL_VOLUME = 22500;
    uint256 private constant CASE_VOLUME = 900;
    uint256 private constant BOTTLE_VOLUME = 75;

    uint256 private _cooldownDuration;
    uint256 private _lockDuration;
    uint256 private _holdingLimit;

    // On commence a 1 pour que parentTokenId = 0 veuille dire "pas de parent"
    uint256 private _nextTokenId = 1;

    mapping(uint256 => WineInfo) private _wines;
    mapping(uint256 => uint256) private _volumes;
    mapping(uint256 => uint256) private _lockedUntil;
    mapping(address => uint256) private _holdings;
    mapping(address => uint256) private _lastActionAt;

    constructor(uint256 cooldown_, uint256 lockDuration_, uint256 holdingLimit_)
        ERC721("Grand Cru", "WINE")
    {
        _cooldownDuration = cooldown_;
        _lockDuration = lockDuration_;
        _holdingLimit = holdingLimit_;
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    // ---------- Production et certification ----------

    function mintBarrel(
        string calldata name,
        uint256 value,
        WineType wineType,
        uint16 vintage,
        string calldata origin,
        string calldata metadataCid
    ) external onlyRole(PRODUCER_ROLE) returns (uint256 tokenId) {
        tokenId = _nextTokenId++;

        WineInfo storage wine = _wines[tokenId];
        wine.name = name;
        wine.tokenType = TokenType.Fut;
        wine.value = value;
        wine.metadataCid = metadataCid;
        wine.createdAt = uint64(block.timestamp);
        wine.lastTransferAt = uint64(block.timestamp);
        wine.wineType = wineType;
        wine.vintage = vintage;
        wine.origin = origin;

        // le volume doit etre connu avant le mint, _update s'en sert
        _volumes[tokenId] = BARREL_VOLUME;
        _mint(msg.sender, tokenId);

        emit BarrelMinted(tokenId, msg.sender);
    }

    function certify(uint256 tokenId, string calldata location, string calldata certificateCid)
        external
        onlyRole(CERTIFIER_ROLE)
    {
        _requireOwned(tokenId);
        WineInfo storage wine = _wines[tokenId];
        if (wine.certifiedBy != address(0)) revert AlreadyCertified(tokenId);

        wine.certifiedBy = msg.sender;
        wine.certificateCid = certificateCid;
        wine.currentLocation = location;

        emit TokenCertified(tokenId, msg.sender, certificateCid);
        emit LocationUpdated(tokenId, msg.sender, location);
    }

    function setLocation(uint256 tokenId, string calldata location) external onlyRole(CERTIFIER_ROLE) {
        _requireOwned(tokenId);
        if (_wines[tokenId].certifiedBy == address(0)) revert NotCertified(tokenId);

        _wines[tokenId].currentLocation = location;
        emit LocationUpdated(tokenId, msg.sender, location);
    }

    // ---------- Conversions (etape 2) ----------

    function bottleBarrelToCases(uint256) external pure returns (uint256[] memory) {
        revert("Not implemented");
    }

    function bottleBarrelToBottles(uint256, uint256) external pure returns (uint256[] memory) {
        revert("Not implemented");
    }

    function groupBottles(uint256[] calldata) external pure returns (uint256) {
        revert("Not implemented");
    }

    function splitCase(uint256) external pure returns (uint256[] memory) {
        revert("Not implemented");
    }

    // ---------- Echange direct (etape 3) ----------

    function proposeSwap(uint256, uint256) external pure returns (uint256) {
        revert("Not implemented");
    }

    function acceptSwap(uint256) external pure {
        revert("Not implemented");
    }

    function cancelSwap(uint256) external pure {
        revert("Not implemented");
    }

    // ---------- Transferts ----------

    // safeTransferFrom passe aussi par transferFrom dans OpenZeppelin 5,
    // donc le cooldown est verifie pour tous les transferts ERC-721.
    function transferFrom(address from, address to, uint256 tokenId) public override {
        _useCooldown(from);
        _useCooldown(to);
        super.transferFrom(from, to, tokenId);
    }

    // Appele pour chaque mint, transfert et burn.
    // Le cooldown n'est pas gere ici: une conversion fait plusieurs mints dans
    // la meme transaction et bloquerait sur son propre cooldown.
    function _update(address to, uint256 tokenId, address auth) internal override returns (address) {
        uint256 unlockAt = _lockedUntil[tokenId];
        address from = super._update(to, tokenId, auth);
        uint256 volume = _volumes[tokenId];

        if (from != address(0) && to != address(0)) {
            WineInfo storage wine = _wines[tokenId];
            if (wine.certifiedBy == address(0)) revert NotCertified(tokenId);
            if (block.timestamp < unlockAt) revert TokenLocked(tokenId, unlockAt);

            wine.previousOwners.push(from);
            wine.lastTransferAt = uint64(block.timestamp);
        }

        if (from != address(0)) {
            _holdings[from] -= volume;
        }

        if (to != address(0)) {
            _holdings[to] += volume;
            if (!hasRole(PRODUCER_ROLE, to) && _holdings[to] > _holdingLimit) {
                revert HoldingLimitExceeded(to, _holdings[to], _holdingLimit);
            }
            _lockedUntil[tokenId] = block.timestamp + _lockDuration;
        } else {
            delete _lockedUntil[tokenId];
        }

        return from;
    }

    function _useCooldown(address account) internal {
        uint256 last = _lastActionAt[account];
        if (last != 0 && block.timestamp < last + _cooldownDuration) {
            revert CooldownActive(account, last + _cooldownDuration);
        }
        _lastActionAt[account] = block.timestamp;
    }

    // ---------- Lecture ----------

    // Les infos d'un token brule restent lisibles pour garder le lien
    // entre un fut et ses bouteilles.
    function getWineInfo(uint256 tokenId) external view returns (WineInfo memory) {
        if (_wines[tokenId].createdAt == 0) revert ERC721NonexistentToken(tokenId);
        return _wines[tokenId];
    }

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        _requireOwned(tokenId);
        return string.concat("ipfs://", _wines[tokenId].metadataCid);
    }

    function volumeOf(TokenType tokenType) public pure returns (uint256) {
        if (tokenType == TokenType.Fut) return BARREL_VOLUME;
        if (tokenType == TokenType.Caisse) return CASE_VOLUME;
        return BOTTLE_VOLUME;
    }

    function tokenVolume(uint256 tokenId) external view returns (uint256) {
        return _volumes[tokenId];
    }

    function holdingOf(address account) external view returns (uint256) {
        return _holdings[account];
    }

    function nextActionAt(address account) external view returns (uint256) {
        uint256 last = _lastActionAt[account];
        if (last == 0) return 0;
        return last + _cooldownDuration;
    }

    // ---------- Configuration ----------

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
