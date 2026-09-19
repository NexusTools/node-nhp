import { Instruction } from "../Instruction";
export declare class Include implements Instruction {
    readonly async = true;
    readonly callsFunction = "__$include";
    private _source;
    private _root?;
    constructor(source: string, root?: string);
    /**
     * Resolve this include to an absolute filename when its source (and root, if
     * given) are plain string literals. Returns undefined for dynamic includes,
     * which can only be resolved at runtime.
     */
    resolveStaticFile(basePath: string): string | undefined;
    generateSource(): string;
}
