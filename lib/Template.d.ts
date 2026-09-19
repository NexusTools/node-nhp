import events = require("events");
import { NHP } from "./NHP";
export declare class Template extends events.EventEmitter {
    private static echoElements;
    private static rawElements;
    private static $break;
    private _nhp;
    private _source;
    private _compiledSource;
    private _compiledVariables;
    private _calledFunctions;
    _compiledScript: any;
    private _dirname;
    private _filename;
    private _compiler?;
    private _fswatcher?;
    readonly variables: string[];
    private _cache;
    static fromCompiled(filename: string, compiledScript: any, variables?: string[], nhp?: NHP): Template;
    constructor(filename: string, nhp: NHP, mutable?: boolean, compiledScript?: any, variables?: string[]);
    /**
     * Render this template and return HTML.
     *
     * @param locals The locals to use for rendering
     * @param cb The callback
     */
    render(locals: any): Promise<string>;
    render(locals: any, cb: (err?: Error, html?: string) => void): void;
    /**
     * Render this template to a stream.
     *
     * @param locals The locals to use for rendering
     * @param stream The target stream
     * @param cb The callback
     */
    renderToStream(locals: any, stream: NodeJS.WritableStream): Promise<void>;
    renderToStream(locals: any, stream: NodeJS.WritableStream, cb: (err?: Error) => void): void;
    static encodeHTML(html: string, attr?: boolean): string;
    /**
     * Get the last successfully generated JavaScript source for this template.
     *
     * @returns The source, or undefined if not compiled yet or an error occured.
     */
    getSource(): string;
    /**
     * Get the last successfully compiled JavaScript executable function source for this template.
     *
     * @returns The compiled function source, or undefined if not compiled yet.
     */
    getCompiledSource(): string;
    /**
     * Generate a Node.js JavaScript module string for this template.
     *
     * The generated module is self-contained: `render`/`renderToStream` build their
     * own minimal vmc from `locals` and never require "nhp". Only `createTemplate`,
     * `__include` (for dynamic includes only, static includes are inlined at compile
     * time) and `__resolver` need a real NHP instance, and they lazily `require("nhp")`
     * only when actually invoked and no `options.nhp` was already supplied.
     *
     * @returns The module source code.
     */
    generateModule(): string;
    /**
     * Alias for generateModule().
     */
    genModule(): string;
    /**
     * Check whether this template has been compiled or not.
     *
     * @returns True if compiled, False otherwise.
     */
    isCompiled(): boolean;
    compile(): void;
    protected run(context: any, out: NodeJS.WritableStream, callback: (err?: Error) => void): void;
    destroy(): void;
}
