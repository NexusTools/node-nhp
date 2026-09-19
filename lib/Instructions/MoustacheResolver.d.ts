import { Instruction } from "../Instruction";
export declare class MoustacheResolver implements Instruction {
    readonly series = true;
    private _key;
    private _attrib;
    private _raw;
    constructor(key: string, attrib: boolean, raw: boolean);
    generateSource(): string;
    callsFunction?: string;
}
