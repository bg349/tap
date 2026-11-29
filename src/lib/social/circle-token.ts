const TOKEN = /^[a-f0-9]{40}$/;
export const validToken = (t: string) => TOKEN.test(t);
