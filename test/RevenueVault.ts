import assert from 'node:assert/strict';
import { describe, it} from 'node:test'; 

import { network } from 'hardhat';

void describe('RevenueVault', async function () {
  const connection = await network.create();
  const { fhevm, viem } = connection;
  const [tunde, ukClient, usClient] = await viem.getWalletClients();

  void it('adds two payment and only the owner can see 1300', async function () {
    const vault = await viem.deployContract('RevenueVault');

    const pay600 = await fhevm.helpers.encryptUint64({
        value: 600,
        contractAddress: vault.address,
        userAddress: ukClient.account.address,
    });
    await vault.write.pay([pay600.externalEuint64, pay600.inputProof], { account: ukClient.account });


    const pay700 = await fhevm.helpers.encryptUint64({
      value: 700,
      contractAddress: vault.address,
      userAddress: usClient.account.address,
    });
    await vault.write.pay([pay700.externalEuint64, pay700.inputProof], { account: usClient.account });

       const clearTotal = await fhevm.helpers.decryptUint64({
      euint64: await vault.read.getTotal(),
      contractAddress: vault.address,
      userAddress: tunde.account.address,
 });
 console.log('Tunde sees total =', clearTotal);
    assert.equal(BigInt(clearTotal), 1300n);

    assert.equal(await vault.read.payerCount(), 2n);


    await assert.rejects(
      fhevm.helpers.decryptUint64({
        euint64: await vault.read.getTotal(),
        contractAddress: vault.address,
        userAddress: ukClient.account.address,
      }),
    );
  });    



})