# 5BLOC - Certification de grands crus sur blockchain

DApp Ethereum où chaque fût, caisse et bouteille de grand cru est un token ERC-721.
Le token garde l'origine du vin, sa localisation, l'historique de ses propriétaires
et le CID IPFS de son certificat.

## Stack

- Solidity 0.8.28, OpenZeppelin 5 (ERC721, AccessControl)
- Hardhat (tests, déploiement)
- IPFS pour les certificats et les métadonnées
- Front en ethers.js + MetaMask (à venir)
- Réseau de test : Sepolia

## Installation

Prérequis : Node.js 22 et npm.

```bash
npm install
cp .env.example .env   # puis remplir SEPOLIA_RPC_URL et DEPLOYER_PRIVATE_KEY
```

Le fichier `.env` n'est jamais commité.

## Commandes

```bash
npm run compile   # compile les contrats
npm test          # lance les tests Hardhat
```

## Structure

```
contracts/   IWineNFT.sol (interface) et WineNFT.sol (implémentation)
test/        tests Hardhat
scripts/     déploiement et données de démo
```

## Organisation de l'équipe

- On ne pousse jamais directement sur `main`.
- Une branche par tâche, nommée selon son type :
  `feat/...`, `fix/...`, `test/...`, `docs/...` (ex. `feat/conversions`).
- Chaque branche passe par une Pull Request vers `main`, relue par un autre membre avant le merge.
- Avant d'ouvrir une PR : `npm run compile` et `npm test` doivent passer.
- Messages de commit courts, en français, qui décrivent le changement
  (ex. « Ajout du cooldown sur les transferts »).
- Les fins de ligne sont forcées en LF par `.gitattributes`.
