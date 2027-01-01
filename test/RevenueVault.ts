import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { network } from 'hardhat';

void describe('RevenueVault', async function () {
  const connection = await network.create();
  const { fhevm, viem } = connection;
  const [tunde, ukClient, usClient] = await viem.getWalletClients();
  const farFuture = 4102444800;

  async function setup() {
    const token = await viem.deployContract('TestToken');
    const vault = await viem.deployContract('RevenueVault', [token.address]);
    return { token, vault };
  }

  async function payFrom(client: typeof ukClient, token: any, vault: any, value: number) {
    await token.write.setOperator([vault.address, farFuture], { account: client.account });
    const enc = await fhevm.helpers.encryptUint64({
      value,
      contractAddress: vault.address,
      userAddress: client.account.address,
    });
    await vault.write.pay([enc.externalEuint64, enc.inputProof], { account: client.account });
  }

  async function ownerSeesTotal(vault: any) {
    return fhevm.helpers.decryptUint64({
      euint64: await vault.read.getTotal(),
      contractAddress: vault.address,
      userAddress: tunde.account.address,
    });
  }

  void it('real tokens move: 600 + 700 = 1300, only the owner can see it', async function () {
    const { token, vault } = await setup();
    await token.write.mint([ukClient.account.address, 1000n]);
    await token.write.mint([usClient.account.address, 1000n]);

    await payFrom(ukClient, token, vault, 600);
    await payFrom(usClient, token, vault, 700);

    const total = await ownerSeesTotal(vault);
    console.log('Tunde sees total =', total);
    assert.equal(BigInt(total), 1300n);
    assert.equal(await vault.read.payerCount(), 2n);

    await assert.rejects(
      fhevm.helpers.decryptUint64({
        euint64: await vault.read.getTotal(),
        contractAddress: vault.address,
        userAddress: ukClient.account.address,
      }),
    );
  });

  void it('an empty wallet cannot fake revenue', async function () {
    const { token, vault } = await setup();
    await token.write.mint([ukClient.account.address, 100n]);

    await payFrom(ukClient, token, vault, 600);

    const total = await ownerSeesTotal(vault);
    console.log('Client had 100, tried to pay 600. Tunde sees total =', total);
    assert.equal(BigInt(total), 0n);
  });
});