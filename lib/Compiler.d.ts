import { Instruction } from "./Instruction";
import { NHP } from "./NHP";
export declare class Compiler {
    private static resolverRegex;
    private static logicRegex;
    _instructions: Array<Instruction>;
    private _nhp;
    private _basePath;
    private _filename;
    private static voidElements;
    static isVoidElement(el: string): boolean;
    constructor(nhp: NHP, basePath: string, filename?: string);
    private static compileText;
    private cancelActive;
    compile(source: any, callback: Function): void;
    inlineIncludes(callback: (err?: Error) => void, seen?: Set<string>): void;
    generateSource(): string;
    optimize(constants: any, callback: Function): void;
    cancel(): void;
}
