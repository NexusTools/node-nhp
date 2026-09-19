import { Instruction } from "./Instruction";
import { NHP } from "./NHP";
interface PartialEntry {
    name: string;
    compiler: Compiler;
}
export declare class Compiler {
    private static logicRegex;
    _instructions: Array<Instruction>;
    private _nhp;
    private _basePath;
    private _filename?;
    private _partials?;
    private static voidElements;
    static isVoidElement(el: string): boolean;
    constructor(nhp: NHP, basePath: string, filename?: string);
    private static compileText;
    private cancelActive?;
    compile(source: any, callback: Function): void;
    /**
     * Recursively resolve any `<?include?>` directives whose file (and root, if
     * given) are static string literals, by compiling the referenced file into a
     * partial function which is called in place. Each distinct file is only
     * compiled once, so repeated includes reuse the same generated function.
     * Includes with dynamic expressions are left as-is and resolved at runtime.
     */
    inlineIncludes(callback: (err?: Error) => void, seen?: Set<string>, partials?: Map<string, PartialEntry>): void;
    /**
     * Names of the partial functions generated for statically resolved includes.
     */
    getPartialNames(): string[];
    generateSource(): string;
    private generateBody;
    getCalledFunctions(): string[];
    optimize(constants: any, callback: Function): void;
    private optimizeInstructions;
    cancel(): void;
}
export {};
