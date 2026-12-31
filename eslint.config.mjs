import core from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";
const config = [...core, ...typescript, { ignores: [".next/**", ".sonarium/**", "next-env.d.ts"] }];

export default config;
