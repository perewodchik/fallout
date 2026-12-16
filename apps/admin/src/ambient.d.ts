declare module 'qrcode-terminal' {
  const qr: { generate(input: string, opts?: { small?: boolean }): void };
  export default qr;
}
declare module 'express' {
  type Handler = (req: any, res: any, next: any) => any;
  interface ExpressApp {
    (req: any, res: any): any;
    use(pathOrFn: string | Handler, ...fns: Handler[]): any;
    get(path: string, ...fns: Handler[]): any;
    post(path: string, ...fns: Handler[]): any;
    delete(path: string, ...fns: Handler[]): any;
  }
  interface ExpressFactory {
    (): ExpressApp;
    json(opts?: { limit?: string }): Handler;
    static(root: string): Handler;
  }
  const express: ExpressFactory;
  export default express;
}
