const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-toolbox/network-helpers");
const {
  COOLDOWN,
  LOCK,
  HOLDING_LIMIT,
  BARREL,
  CASE,
  BOTTLE,
  ROUGE,
  deployFixture,
  smallLimitFixture,
  mintBarrel,
  mintCertifiedBarrel,
} = require("./fixtures");

describe("WineNFT - socle", function () {
  describe("Déploiement", function () {
    it("garde les paramètres passés au constructeur", async function () {
      const { wine } = await loadFixture(deployFixture);
      expect(await wine.cooldownDuration()).to.equal(COOLDOWN);
      expect(await wine.lockDuration()).to.equal(LOCK);
      expect(await wine.holdingLimit()).to.equal(HOLDING_LIMIT);
    });

    it("donne le rôle admin au déployeur", async function () {
      const { wine, admin } = await loadFixture(deployFixture);
      expect(await wine.hasRole(await wine.DEFAULT_ADMIN_ROLE(), admin.address)).to.be.true;
    });

    it("renvoie le volume de chaque type de token", async function () {
      const { wine } = await loadFixture(deployFixture);
      expect(await wine.volumeOf(BARREL)).to.equal(22500);
      expect(await wine.volumeOf(CASE)).to.equal(900);
      expect(await wine.volumeOf(BOTTLE)).to.equal(75);
    });

    it("supporte ERC-721 et AccessControl", async function () {
      const { wine } = await loadFixture(deployFixture);
      expect(await wine.supportsInterface("0x80ac58cd")).to.be.true;
      expect(await wine.supportsInterface("0x7965db0b")).to.be.true;
    });
  });

  describe("mintBarrel", function () {
    it("crée un fût pour le producteur, à partir de l'id 1", async function () {
      const { wine, producer } = await loadFixture(deployFixture);

      await expect(
        wine.connect(producer).mintBarrel("Chateau Test 2015", 1000, ROUGE, 2015, "Pauillac", "bafyMeta")
      )
        .to.emit(wine, "BarrelMinted")
        .withArgs(1, producer.address);

      expect(await wine.ownerOf(1)).to.equal(producer.address);
      expect(await wine.tokenVolume(1)).to.equal(22500);
      expect(await wine.holdingOf(producer.address)).to.equal(22500);
    });

    it("remplit les informations du vin", async function () {
      const { wine, producer } = await loadFixture(deployFixture);
      const tokenId = await mintBarrel(wine, producer);
      const now = await time.latest();

      const info = await wine.getWineInfo(tokenId);
      expect(info.name).to.equal("Chateau Test 2015");
      expect(info.tokenType).to.equal(BARREL);
      expect(info.value).to.equal(1000);
      expect(info.metadataCid).to.equal("bafyMetadataCid");
      expect(info.certificateCid).to.equal("");
      expect(info.previousOwners).to.deep.equal([]);
      expect(info.createdAt).to.equal(now);
      expect(info.lastTransferAt).to.equal(now);
      expect(info.vintage).to.equal(2015);
      expect(info.certifiedBy).to.equal(ethers.ZeroAddress);
      expect(info.parentTokenId).to.equal(0);
    });

    it("verrouille le fût dès sa création", async function () {
      const { wine, producer } = await loadFixture(deployFixture);
      const tokenId = await mintBarrel(wine, producer);
      expect(await wine.lockedUntil(tokenId)).to.equal((await time.latest()) + LOCK);
    });

    it("refuse un compte sans le rôle producteur", async function () {
      const { wine, alice } = await loadFixture(deployFixture);
      await expect(
        wine.connect(alice).mintBarrel("Faux", 1, ROUGE, 2015, "Nulle part", "bafy")
      ).to.be.revertedWithCustomError(wine, "AccessControlUnauthorizedAccount");
    });

    it("n'applique pas la limite de possession au producteur", async function () {
      const { wine, producer } = await loadFixture(smallLimitFixture);
      await mintBarrel(wine, producer);
      await mintBarrel(wine, producer);
      expect(await wine.holdingOf(producer.address)).to.equal(45000);
    });
  });

  describe("tokenURI", function () {
    it("pointe vers les métadonnées sur IPFS", async function () {
      const { wine, producer } = await loadFixture(deployFixture);
      const tokenId = await mintBarrel(wine, producer);
      expect(await wine.tokenURI(tokenId)).to.equal("ipfs://bafyMetadataCid");
    });

    it("revert pour un token qui n'existe pas", async function () {
      const { wine } = await loadFixture(deployFixture);
      await expect(wine.tokenURI(42)).to.be.revertedWithCustomError(wine, "ERC721NonexistentToken");
    });
  });

  describe("certify", function () {
    it("enregistre le certificateur, le certificat et la localisation", async function () {
      const { wine, producer, certifier } = await loadFixture(deployFixture);
      const tokenId = await mintBarrel(wine, producer);

      await expect(wine.connect(certifier).certify(tokenId, "Cave de Lyon", "bafyCertif"))
        .to.emit(wine, "TokenCertified")
        .withArgs(tokenId, certifier.address, "bafyCertif")
        .and.to.emit(wine, "LocationUpdated")
        .withArgs(tokenId, certifier.address, "Cave de Lyon");

      const info = await wine.getWineInfo(tokenId);
      expect(info.certifiedBy).to.equal(certifier.address);
      expect(info.certificateCid).to.equal("bafyCertif");
      expect(info.currentLocation).to.equal("Cave de Lyon");
    });

    it("refuse un compte sans le rôle certificateur", async function () {
      const { wine, producer } = await loadFixture(deployFixture);
      const tokenId = await mintBarrel(wine, producer);
      await expect(
        wine.connect(producer).certify(tokenId, "Cave", "bafy")
      ).to.be.revertedWithCustomError(wine, "AccessControlUnauthorizedAccount");
    });

    it("refuse de certifier deux fois le même token", async function () {
      const { wine, producer, certifier } = await loadFixture(deployFixture);
      const tokenId = await mintBarrel(wine, producer);
      await wine.connect(certifier).certify(tokenId, "Cave", "bafy");

      await expect(wine.connect(certifier).certify(tokenId, "Autre cave", "bafy2"))
        .to.be.revertedWithCustomError(wine, "AlreadyCertified")
        .withArgs(tokenId);
    });

    it("refuse un token qui n'existe pas", async function () {
      const { wine, certifier } = await loadFixture(deployFixture);
      await expect(
        wine.connect(certifier).certify(42, "Cave", "bafy")
      ).to.be.revertedWithCustomError(wine, "ERC721NonexistentToken");
    });
  });

  describe("setLocation", function () {
    it("permet au certificateur de déplacer un token certifié", async function () {
      const { wine, producer, certifier } = await loadFixture(deployFixture);
      const tokenId = await mintCertifiedBarrel(wine, producer, certifier);

      await expect(wine.connect(certifier).setLocation(tokenId, "Entrepôt de Bordeaux"))
        .to.emit(wine, "LocationUpdated")
        .withArgs(tokenId, certifier.address, "Entrepôt de Bordeaux");
      expect((await wine.getWineInfo(tokenId)).currentLocation).to.equal("Entrepôt de Bordeaux");
    });

    it("refuse un token pas encore certifié", async function () {
      const { wine, producer, certifier } = await loadFixture(deployFixture);
      const tokenId = await mintBarrel(wine, producer);
      await expect(wine.connect(certifier).setLocation(tokenId, "Cave"))
        .to.be.revertedWithCustomError(wine, "NotCertified")
        .withArgs(tokenId);
    });

    it("refuse le propriétaire s'il n'est pas certificateur", async function () {
      const { wine, producer, certifier } = await loadFixture(deployFixture);
      const tokenId = await mintCertifiedBarrel(wine, producer, certifier);
      await expect(
        wine.connect(producer).setLocation(tokenId, "Chez moi")
      ).to.be.revertedWithCustomError(wine, "AccessControlUnauthorizedAccount");
    });
  });

  describe("Transferts", function () {
    it("refuse de transférer un token non certifié", async function () {
      const { wine, producer, alice } = await loadFixture(deployFixture);
      const tokenId = await mintBarrel(wine, producer);
      await time.increase(LOCK);

      await expect(wine.connect(producer).transferFrom(producer.address, alice.address, tokenId))
        .to.be.revertedWithCustomError(wine, "NotCertified")
        .withArgs(tokenId);
    });

    it("refuse de transférer un token encore verrouillé", async function () {
      const { wine, producer, certifier, alice } = await loadFixture(deployFixture);
      const tokenId = await mintBarrel(wine, producer);
      await wine.connect(certifier).certify(tokenId, "Cave", "bafy");

      await expect(
        wine.connect(producer).transferFrom(producer.address, alice.address, tokenId)
      ).to.be.revertedWithCustomError(wine, "TokenLocked");
    });

    it("met à jour le propriétaire, l'historique et les volumes", async function () {
      const { wine, producer, certifier, alice } = await loadFixture(deployFixture);
      const tokenId = await mintCertifiedBarrel(wine, producer, certifier);

      await wine.connect(producer).transferFrom(producer.address, alice.address, tokenId);
      const now = await time.latest();

      const info = await wine.getWineInfo(tokenId);
      expect(await wine.ownerOf(tokenId)).to.equal(alice.address);
      expect(info.previousOwners).to.deep.equal([producer.address]);
      expect(info.lastTransferAt).to.equal(now);
      expect(await wine.holdingOf(producer.address)).to.equal(0);
      expect(await wine.holdingOf(alice.address)).to.equal(22500);
    });

    it("garde tous les anciens propriétaires dans l'ordre", async function () {
      const { wine, producer, certifier, alice, bob } = await loadFixture(deployFixture);
      const tokenId = await mintCertifiedBarrel(wine, producer, certifier);

      await wine.connect(producer).transferFrom(producer.address, alice.address, tokenId);
      await time.increase(LOCK);
      await wine.connect(alice).transferFrom(alice.address, bob.address, tokenId);

      const info = await wine.getWineInfo(tokenId);
      expect(info.previousOwners).to.deep.equal([producer.address, alice.address]);
    });

    it("verrouille le token chez son nouveau propriétaire", async function () {
      const { wine, producer, certifier, alice, bob } = await loadFixture(deployFixture);
      const tokenId = await mintCertifiedBarrel(wine, producer, certifier);

      await wine.connect(producer).transferFrom(producer.address, alice.address, tokenId);
      const unlockAt = (await time.latest()) + LOCK;
      expect(await wine.lockedUntil(tokenId)).to.equal(unlockAt);

      // le cooldown d'alice (5 min) est passe mais pas le lock (10 min)
      await time.increase(COOLDOWN);
      await expect(wine.connect(alice).transferFrom(alice.address, bob.address, tokenId))
        .to.be.revertedWithCustomError(wine, "TokenLocked")
        .withArgs(tokenId, unlockAt);
    });

    it("permet à un opérateur approuvé de transférer", async function () {
      const { wine, producer, certifier, alice, bob } = await loadFixture(deployFixture);
      const tokenId = await mintCertifiedBarrel(wine, producer, certifier);

      await wine.connect(producer).approve(bob.address, tokenId);
      await wine.connect(bob).transferFrom(producer.address, alice.address, tokenId);
      expect(await wine.ownerOf(tokenId)).to.equal(alice.address);
    });

    it("refuse un transfert par un compte non autorisé", async function () {
      const { wine, producer, certifier, alice, bob } = await loadFixture(deployFixture);
      const tokenId = await mintCertifiedBarrel(wine, producer, certifier);

      await expect(
        wine.connect(bob).transferFrom(producer.address, alice.address, tokenId)
      ).to.be.revertedWithCustomError(wine, "ERC721InsufficientApproval");
    });
  });

  describe("Cooldown", function () {
    it("bloque l'émetteur pendant le cooldown", async function () {
      const { wine, producer, certifier, alice, bob } = await loadFixture(deployFixture);
      const first = await mintCertifiedBarrel(wine, producer, certifier);
      const second = await mintCertifiedBarrel(wine, producer, certifier);

      await wine.connect(producer).transferFrom(producer.address, alice.address, first);
      const availableAt = (await time.latest()) + COOLDOWN;

      await expect(wine.connect(producer).transferFrom(producer.address, bob.address, second))
        .to.be.revertedWithCustomError(wine, "CooldownActive")
        .withArgs(producer.address, availableAt);
      expect(await wine.nextActionAt(producer.address)).to.equal(availableAt);
    });

    it("bloque aussi le destinataire pendant le cooldown", async function () {
      const { wine, producer, otherProducer, certifier, alice } = await loadFixture(deployFixture);
      const first = await mintCertifiedBarrel(wine, producer, certifier);
      const second = await mintCertifiedBarrel(wine, otherProducer, certifier);

      await wine.connect(producer).transferFrom(producer.address, alice.address, first);

      await expect(
        wine.connect(otherProducer).transferFrom(otherProducer.address, alice.address, second)
      )
        .to.be.revertedWithCustomError(wine, "CooldownActive")
        .withArgs(alice.address, (await time.latest()) + COOLDOWN);
    });

    it("autorise une nouvelle transaction une fois le cooldown passé", async function () {
      const { wine, producer, certifier, alice, bob } = await loadFixture(deployFixture);
      const first = await mintCertifiedBarrel(wine, producer, certifier);
      const second = await mintCertifiedBarrel(wine, producer, certifier);

      await wine.connect(producer).transferFrom(producer.address, alice.address, first);
      await time.increase(COOLDOWN);
      await wine.connect(producer).transferFrom(producer.address, bob.address, second);

      expect(await wine.ownerOf(second)).to.equal(bob.address);
    });

    it("s'applique aussi à safeTransferFrom", async function () {
      const { wine, producer, certifier, alice, bob } = await loadFixture(deployFixture);
      const first = await mintCertifiedBarrel(wine, producer, certifier);
      const second = await mintCertifiedBarrel(wine, producer, certifier);

      await wine
        .connect(producer)
        ["safeTransferFrom(address,address,uint256)"](producer.address, alice.address, first);

      await expect(
        wine.connect(producer)["safeTransferFrom(address,address,uint256)"](producer.address, bob.address, second)
      ).to.be.revertedWithCustomError(wine, "CooldownActive");
    });

    it("vaut 0 pour un compte qui n'a encore rien fait", async function () {
      const { wine, alice } = await loadFixture(deployFixture);
      expect(await wine.nextActionAt(alice.address)).to.equal(0);
    });
  });

  describe("Limite de possession", function () {
    it("refuse un transfert qui dépasse la limite", async function () {
      const { wine, producer, certifier, alice } = await loadFixture(smallLimitFixture);
      const first = await mintCertifiedBarrel(wine, producer, certifier);
      const second = await mintCertifiedBarrel(wine, producer, certifier);

      await wine.connect(producer).transferFrom(producer.address, alice.address, first);
      await time.increase(COOLDOWN);

      await expect(wine.connect(producer).transferFrom(producer.address, alice.address, second))
        .to.be.revertedWithCustomError(wine, "HoldingLimitExceeded")
        .withArgs(alice.address, 45000, 22500);
    });

    it("libère de la place quand on cède un token", async function () {
      const { wine, producer, certifier, alice, bob } = await loadFixture(smallLimitFixture);
      const first = await mintCertifiedBarrel(wine, producer, certifier);
      const second = await mintCertifiedBarrel(wine, producer, certifier);

      await wine.connect(producer).transferFrom(producer.address, alice.address, first);
      await time.increase(LOCK);
      await wine.connect(alice).transferFrom(alice.address, bob.address, first);
      await time.increase(COOLDOWN);
      await wine.connect(producer).transferFrom(producer.address, alice.address, second);

      expect(await wine.holdingOf(alice.address)).to.equal(22500);
    });

    it("exempte un producteur qui reçoit un token", async function () {
      const { wine, producer, otherProducer, certifier } = await loadFixture(smallLimitFixture);
      const tokenId = await mintCertifiedBarrel(wine, producer, certifier);
      await mintBarrel(wine, otherProducer);

      await wine.connect(producer).transferFrom(producer.address, otherProducer.address, tokenId);
      expect(await wine.holdingOf(otherProducer.address)).to.equal(45000);
    });
  });

  describe("getWineInfo", function () {
    it("revert pour un token qui n'existe pas", async function () {
      const { wine } = await loadFixture(deployFixture);
      await expect(wine.getWineInfo(42)).to.be.revertedWithCustomError(wine, "ERC721NonexistentToken");
    });
  });
});
