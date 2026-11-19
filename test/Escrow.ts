import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture, time } from "@nomicfoundation/hardhat-toolbox/network-helpers";

describe("Escrow", function () {
  async function fixture() {
    const [owner, buyer, seller, attacker] = await ethers.getSigners();
    const Escrow = await ethers.getContractFactory("Escrow");
    const escrow = await Escrow.deploy(owner.address, owner.address);
    return { escrow, owner, buyer, seller, attacker };
  }

  it("creates a funded deal and releases through pull payment", async function () {
    const { escrow, buyer, seller } = await loadFixture(fixture);
    const expiry = (await time.latest()) + 3600;
    await expect(escrow.connect(buyer).createDeal(seller.address, expiry, "ipfs://order-1", { value: ethers.parseEther("1") }))
      .to.emit(escrow, "DealCreated");
    await expect(escrow.connect(buyer).release(0)).to.emit(escrow, "DealReleased");
    expect(await escrow.withdrawable(seller.address)).to.equal(ethers.parseEther("1"));
    await expect(escrow.connect(seller).withdraw()).to.changeEtherBalance(seller, ethers.parseEther("1"));
  });

  it("rejects invalid creation and unauthorized actions", async function () {
    const { escrow, buyer, seller, attacker } = await loadFixture(fixture);
    const expiry = (await time.latest()) + 3600;
    await expect(escrow.connect(buyer).createDeal(seller.address, expiry, "", { value: 0 }))
      .to.be.revertedWithCustomError(escrow, "InvalidAmount");
    await escrow.connect(buyer).createDeal(seller.address, expiry, "", { value: 1 });
    await expect(escrow.connect(attacker).release(0)).to.be.revertedWithCustomError(escrow, "NotBuyer");
    await expect(escrow.connect(attacker).resolveDispute(0, true)).to.be.revertedWithCustomError(escrow, "NotArbiter");
  });

  it("supports disputes and arbiter decisions", async function () {
    const { escrow, buyer, seller, owner } = await loadFixture(fixture);
    await escrow.connect(buyer).createDeal(seller.address, (await time.latest()) + 3600, "order", { value: 100 });
    await escrow.connect(seller).dispute(0);
    await expect(escrow.connect(owner).resolveDispute(0, false)).to.emit(escrow, "DealResolved");
    expect(await escrow.withdrawable(buyer.address)).to.equal(100);
  });

  it("allows only the buyer to refund after expiry", async function () {
    const { escrow, buyer, seller, attacker } = await loadFixture(fixture);
    const expiry = (await time.latest()) + 100;
    await escrow.connect(buyer).createDeal(seller.address, expiry, "late", { value: 100 });
    await expect(escrow.connect(buyer).refundAfterExpiry(0)).to.be.revertedWithCustomError(escrow, "ExpiryNotReached");
    await time.increaseTo(expiry);
    await expect(escrow.connect(attacker).refundAfterExpiry(0)).to.be.revertedWithCustomError(escrow, "NotBuyer");
    await escrow.connect(buyer).refundAfterExpiry(0);
    expect(await escrow.withdrawable(buyer.address)).to.equal(100);
  });

  it("prevents a second terminal action", async function () {
    const { escrow, buyer, seller } = await loadFixture(fixture);
    await escrow.connect(buyer).createDeal(seller.address, (await time.latest()) + 3600, "one-shot", { value: 1 });
    await escrow.connect(buyer).release(0);
    await expect(escrow.connect(buyer).release(0)).to.be.revertedWithCustomError(escrow, "InvalidStatus");
  });

  it("blocks a reentrant withdrawal attempt", async function () {
    const { escrow, buyer, owner } = await loadFixture(fixture);
    const Receiver = await ethers.getContractFactory("ReentrancyReceiver");
    const receiver = await Receiver.deploy(await escrow.getAddress());
    await escrow.connect(buyer).createDeal(await receiver.getAddress(), (await time.latest()) + 3600, "attack", { value: 100 });
    await escrow.connect(buyer).release(0);
    await expect(receiver.connect(owner).withdrawFromEscrow()).to.changeEtherBalance(receiver, 100);
    expect(await escrow.withdrawable(await receiver.getAddress())).to.equal(0);
    expect(await receiver.attempted()).to.equal(true);
  });
});
