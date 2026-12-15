import { preview } from "vite";

// Use Vite's API so editor hooks injected into the CLI cannot intercept startup.
const url = new URL(process.argv[2]);
const options = { host: url.hostname, port: Number(url.port), strictPort: true };

const server = await preview({ preview: options });
server.printUrls();
