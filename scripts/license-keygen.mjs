import { generateKeyPairSync } from 'node:crypto'

const { privateKey, publicKey } = generateKeyPairSync('ed25519')
const privateDer = privateKey.export({ type: 'pkcs8', format: 'der' })
const publicDer = publicKey.export({ type: 'spki', format: 'der' })

process.stdout.write(`${JSON.stringify({
  privateKey: privateDer.toString('base64'),
  publicKey: publicDer.subarray(-32).toString('base64'),
}, null, 2)}\n`)
