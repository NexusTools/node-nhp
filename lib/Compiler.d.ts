import { Instruction } from "./Instruction";
import { NHP } from "./NHP";
export declare class Compiler {
    private static resolverRegex;
    private static logicRegex;
    _instructions: Array<Instruction>;
    private _nhp;
    private _basePath;
    private _filename?;
    private static voidElements;
    static isVoidElement(el: string): boolean;
    constructor(nhp: NHP, basePath: string, filename?: string);
    private static compileText;
    private cancelActive?;
    compile(source: any, callback: Function): void;
    /**
     * Recursively inline any `<?include?>` directives whose file (and root, if
     * given) are static string literals, by compiling the referenced file and
     * splicing its instructions in place. Includes with dynamic expressions are
     * left as-is and resolved at runtime instead.
     */
    inlineIncludes(callback: (err?: Error) => void, seen?: Set<string>): void;
    generateSource(): string;
    getCalledFunctions(): string[];
    optimize(constants: any, callback: Function): void;
    cancel(): void;
}
