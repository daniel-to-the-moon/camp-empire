/** tsc 不引入 @types/node。Host Q 预览测试只读一个文件。 */
declare module 'node:fs' {
  export function readFileSync(path: string): Uint8Array;
}
