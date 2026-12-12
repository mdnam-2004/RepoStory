export const limits = Object.freeze({ compressed: 25 << 20, expanded: 100 << 20, entries: 5000, file: 1 << 20, sources: 1000 });
export const codeFile = path => /\.(?:[jt]sx?)$/i.test(path);
export const excluded = /(?:^|\/)(?:\.git|\.env(?:\..*)?|node_modules|dist|build|coverage|\.next|\.ssh|\.aws|credentials(?:\..*)?|secrets?(?:\..*)?|id_(?:rsa|ed25519)|[^/]+\.(?:pem|key|p12|pfx))(?:\/|$)/i;
export const allowed = path => codeFile(path) || /(?:^|\/)(?:tsconfig(?:\.[\w-]+)*\.json|package\.json|readme(?:\.md)?)$/i.test(path);
