/// <reference types="node" />

import {Instruction} from "../Instruction";

export class Custom implements Instruction {
    generateSource: () => string;
    constructor(generateSource: () => string) {
        this.generateSource = generateSource;
    }
}