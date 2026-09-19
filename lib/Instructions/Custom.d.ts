import { Instruction } from "../Instruction";
export declare class Custom implements Instruction {
    generateSource: () => string;
    constructor(generateSource: () => string);
}
