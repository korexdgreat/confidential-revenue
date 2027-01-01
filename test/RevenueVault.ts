import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { network } from 'hardhat';

void describe('RevenueVault', async function () {
  const connection = await network.create();
  const { fhevm, viem } = connection;
  const [tunde, ukClient, usClient, lender] = await viem.getWalletClients();
  const farFuture = 4102444800;

  async function setup() {
    const token = await viem.deployContract('TestToken');
    const vault = await viem.deployContract('RevenueVault', [token.address]);
    return { token, vault };
  }

  type Deployed = Awaited<ReturnType<typeof setup>>;

  async function payFrom(client: typeof ukClient, token: Deployed['token'], vault: Deployed['vault'], value: number) {
    await token.write.setOperator([vault.address, farFuture], { account: client.account });
    const enc = await fhevm.helpers.encryptUint64({
      value,
      contractAddress: vault.address,
      userAddress: client.account.address,
    });
    await vault.write.pay([enc.externalEuint64, enc.inputProof], { account: client.account });
  }

  async function ownerSeesTotal(vault: Deployed['vault']) {
    return fhevm.helpers.decryptUint64({
      euint64: await vault.read.getTotal(),
      contractAddress: vault.address,
      userAddress: tunde.account.address,
    });
  }

  async function ownerSeesPayers(vault: Deployed['vault']) {
    return fhevm.helpers.decryptUint64({
      euint64: await vault.read.getPayerCount(),
      contractAddress: vault.address,
      userAddress: tunde.account.address,
    });
  }

  async function lenderSeesResult(vault: Deployed['vault']) {
    return fhevm.helpers.decryptBool({
      ebool: await vault.read.getResult([lender.account.address]),
      contractAddress: vault.address,
      userAddress: lender.account.address,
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

    const payers = await ownerSeesPayers(vault);
    console.log('Tunde sees payers =', payers);
    assert.equal(BigInt(payers), 2n);

    await assert.rejects(
      fhevm.helpers.decryptUint64({
        euint64: await vault.read.getTotal(),
        contractAddress: vault.address,
        userAddress: ukClient.account.address,
      }),
    );
  });

  void it('an empty wallet cannot fake revenue or payers', async function () {
    const { token, vault } = await setup();
    await token.write.mint([ukClient.account.address, 100n]);

    await payFrom(ukClient, token, vault, 600);

    const total = await ownerSeesTotal(vault);
    console.log('Client had 100, tried to pay 600. Tunde sees total =', total);
    assert.equal(BigInt(total), 0n);

    const payers = await ownerSeesPayers(vault);
    console.log('Zero payment counted as payer?', payers);
    assert.equal(BigInt(payers), 0n);
  });

  void it('lender sees only YES or NO', async function () {
    const { token, vault } = await setup();
    await token.write.mint([ukClient.account.address, 1000n]);
    await token.write.mint([usClient.account.address, 1000n]);
    await payFrom(ukClient, token, vault, 600);
    await payFrom(usClient, token, vault, 700);

    await vault.write.proveToLender([lender.account.address, 1000n, 2n]);
    const yes = await lenderSeesResult(vault);
    console.log('Revenue >= 1000 and >= 2 payers?', yes);
    assert.equal(yes, true);

    await vault.write.proveToLender([lender.account.address, 5000n, 2n]);
    const no = await lenderSeesResult(vault);
    console.log('Revenue >= 5000 and >= 2 payers?', no);
    assert.equal(no, false);

    await assert.rejects(
      fhevm.helpers.decryptUint64({
        euint64: await vault.read.getTotal(),
        contractAddress: vault.address,
        userAddress: lender.account.address,
      }),
    );

    await assert.rejects(vault.write.proveToLender([lender.account.address, 1000n, 2n], { account: ukClient.account }));
  });
});
