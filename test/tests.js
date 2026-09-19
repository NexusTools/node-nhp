"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
Object.defineProperty(exports, "__esModule", { value: true });
require("source-map-support").install();
const Template_1 = require("../lib/Template");
const NHP_1 = require("../lib/NHP");
const path = require("path");
const stream_1 = require("stream");
const childProcess = require("child_process");
const fs = require("fs");
const os = require("os");
const instances = new Set();
function compiledTemplate(nhp, filename) {
    instances.add(nhp);
    const template = nhp.template(path.resolve(__dirname, filename), false);
    return new Promise((resolve, reject) => {
        template.once("compiled", () => resolve(template));
        template.once("error", reject);
    });
}
function render(template, locals) {
    return new Promise((resolve, reject) => {
        template.render(locals, (err, html) => err ? reject(err) : resolve(html || ""));
    });
}
function renderToStream(template, locals) {
    const stream = new stream_1.PassThrough();
    let html = "";
    stream.on("data", (chunk) => html += chunk.toString());
    return new Promise((resolve, reject) => {
        stream.once("error", reject);
        stream.once("end", () => resolve(html));
        template.renderToStream(locals, stream, (err) => {
            if (err)
                reject(err);
        });
    });
}
describe('api', () => {
    afterEach(() => {
        instances.forEach((nhp) => nhp.destroy());
        instances.clear();
    });
    it('compiles and renders a template', () => __awaiter(void 0, void 0, void 0, function* () {
        const template = yield compiledTemplate(new NHP_1.NHP(), "test.nhp");
        const html = yield render(template, {
            platform: "nodejs",
            title: "Many people",
            entries: [
                "Dog",
                "Snake",
                "Hamster",
                "Bird",
                "Cat",
                "Cow"
            ],
            html: "<textarea></textarea>",
            name: false
        });
        expect(html).toContain("Father Harrington");
    }));
    it('renders false.nhp', () => __awaiter(void 0, void 0, void 0, function* () {
        const template = yield compiledTemplate(new NHP_1.NHP(), "false.nhp");
        yield expect(render(template, {
            platform: "nodejs",
            name: false
        })).resolves.toBeDefined();
    }));
    it('translates false.nhp', () => __awaiter(void 0, void 0, void 0, function* () {
        const template = yield compiledTemplate(new NHP_1.NHP(), "false.nhp");
        yield expect(render(template, {
            __: function (text) {
                return text.replace(/Entry/ig, "Soup");
            },
            platform: "nodejs",
            name: false
        })).resolves.toBeDefined();
    }));
    it('completes an include when its compiled implementation is unavailable', () => __awaiter(void 0, void 0, void 0, function* () {
        const nhp = new NHP_1.NHP();
        const template = yield compiledTemplate(nhp, "false.nhp");
        const includedTemplate = {
            _compiledScript: undefined,
            once: (event, listener) => {
                if (event === "compiled")
                    process.nextTick(listener);
            },
            removeListener: () => undefined
        };
        nhp.template = () => includedTemplate;
        template._compiledScript = (vmc) => vmc.__$include("child");
        yield expect(render(template, {})).rejects.toThrow("Template compiled emitted, but implementation is missing");
    }));
    it('inlines static includes at compile time', () => __awaiter(void 0, void 0, void 0, function* () {
        const nhp = new NHP_1.NHP();
        const template = yield compiledTemplate(nhp, "test.nhp");
        const source = template.getSource();
        expect(source).not.toContain("__include(");
        expect(source).toContain("Footer");
        const html = yield render(template, {
            platform: "nodejs",
            title: "Many people",
            entries: ["Dog"],
            html: "",
            name: false
        });
        expect(html).toContain("Footer");
    }));
    it('still resolves dynamic includes at runtime', () => __awaiter(void 0, void 0, void 0, function* () {
        const nhp = new NHP_1.NHP();
        const template = yield compiledTemplate(nhp, "dynamic-include.nhp");
        expect(template.getSource()).toContain("__$include(");
        yield expect(render(template, {})).resolves.toContain("dynamic partial content");
    }));
    it('renders directives, escaping, and object iteration', () => __awaiter(void 0, void 0, void 0, function* () {
        const template = yield compiledTemplate(new NHP_1.NHP(), "comprehensive.nhp");
        const html = yield render(template, {
            attribute: '"quoted"',
            escaped: "<escaped>",
            raw: "<raw>",
            object: { first: "one", second: "two" }
        });
        expect(html).toContain('data-value="&quot;quoted&quot;"');
        expect(html).toContain("before &lt;escaped&gt; <raw>");
        expect(html).toContain("enabled");
        expect(html).not.toContain("wrong");
        expect(html).toContain('{"one":1,"empty":{}}');
        expect(html).toContain("first,second");
        expect(html).toContain('["first","second"]|exec');
        expect(html).toContain("first=one;second=two;");
    }));
    it('renders asynchronous resolver values with escaping', () => __awaiter(void 0, void 0, void 0, function* () {
        const nhp = new NHP_1.NHP();
        nhp.installResolver("lookup", (callback) => process.nextTick(() => callback(undefined, "<resolved>")));
        const template = yield compiledTemplate(nhp, "test.nhp");
        yield expect(render(template, {
            platform: "nodejs",
            title: "Many people",
            entries: [],
            html: "",
            name: false
        })).resolves.toContain("&lt;resolved&gt;");
    }));
    it('awaits promises returned by moustache expressions', () => __awaiter(void 0, void 0, void 0, function* () {
        const filename = path.resolve(__dirname, "async-self.nhp");
        const source = yield fs.promises.readFile(filename, "utf8");
        const template = yield compiledTemplate(new NHP_1.NHP(), "async-self.nhp");
        yield expect(render(template, { fs: fs.promises })).resolves.toBe("<textarea>" + Template_1.Template.encodeHTML(source) + "</textarea>");
    }));
    it('awaits promises throughout templates and generated modules', () => __awaiter(void 0, void 0, void 0, function* () {
        const filename = path.resolve(__dirname, "promises.nhp");
        const source = yield fs.promises.readFile(filename, "utf8");
        const nhp = new NHP_1.NHP();
        const template = yield compiledTemplate(nhp, "promises.nhp");
        const createLocals = () => ({
            fs: fs.promises,
            escapedPromise: Promise.resolve("<escaped>"),
            rawPromise: Promise.resolve("<strong>raw</strong>"),
            delayed: (value) => new Promise((resolve) => setImmediate(() => resolve(value))),
            rejected: () => Promise.reject(new Error("promised failure")),
            __: (text) => Promise.resolve(text.replace("translated", "TRANSLATED"))
        });
        const assertPromiseOutput = (html, ownSource) => {
            const renderedOutput = html.replace(/<textarea>[\s\S]*?<\/textarea>/, "");
            expect(html).toContain("TRANSLATED");
            expect(html).toContain("<textarea>" + Template_1.Template.encodeHTML(ownSource) + "</textarea>");
            expect(html).toContain("&lt;escaped&gt;");
            expect(html).toContain("<strong>raw</strong>");
            expect(html).toContain("condition resolved");
            expect(renderedOutput).not.toContain("wrong branch");
            expect(html).toContain("first|second mapped value");
            expect(html).toContain("<li>one</li><li>two</li>");
            expect(html).toContain('{"ok":true}');
            expect(html).toContain("<error>Error: promised failure</error>");
            expect(html).toContain("finished");
        };
        assertPromiseOutput(yield template.render(createLocals()), source);
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), "nhp-promises-"));
        const moduleFile = path.join(directory, "promises.js");
        const moduleSource = template.generateModule();
        fs.writeFileSync(moduleFile, moduleSource, "utf8");
        try {
            const generated = require(moduleFile);
            assertPromiseOutput(yield generated(createLocals()), moduleSource);
        }
        finally {
            fs.rmSync(directory, { recursive: true, force: true });
        }
    }));
    it('ends render streams after writing output', () => __awaiter(void 0, void 0, void 0, function* () {
        const template = yield compiledTemplate(new NHP_1.NHP(), "false.nhp");
        yield expect(renderToStream(template, { platform: "nodejs", name: false })).resolves.toContain("Entry 1");
    }));
    it('manages constants, processors, and generated source', () => __awaiter(void 0, void 0, void 0, function* () {
        const nhp = NHP_1.NHP.create({ greeting: "hello" });
        nhp.assignConstants({ subject: "world" });
        nhp.setConstant("punctuation", "!");
        nhp.installProcessor("custom", () => new NHP_1.NHP.Instructions.Custom(() => '__out.write(greeting + " " + subject + punctuation);'));
        const template = yield compiledTemplate(nhp, "custom.nhp");
        yield expect(render(template, {})).resolves.toContain("hello world!");
        expect(nhp.constant("greeting")).toBe("hello");
        expect(nhp.deleteConstant("punctuation")).toBe(true);
        expect(nhp.hasConstant("punctuation")).toBe(false);
        expect(() => nhp.setConstant("greeting", "again")).toThrow("Cannot redefine constant");
        expect(() => nhp.processingInstruction("missing", "")).toThrow("No processor found");
        yield expect(new Promise((resolve, reject) => nhp.genSource(path.resolve(__dirname, "custom.nhp"), (err, source) => err ? reject(err) : resolve(source)))).resolves.toContain("greeting");
    }));
    it('compiles a template through the CLI binary', () => {
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), "nhp-cli-"));
        const input = path.join(directory, "page.nhp");
        const output = path.join(directory, "page.html");
        fs.writeFileSync(input, "<main>Hello {{name}}</main>");
        try {
            const stdout = childProcess.execFileSync(process.execPath, [path.resolve(__dirname, "../bin/nhp.js"), input], { encoding: "utf8" });
            expect(stdout.trim()).toBe(output);
            expect(fs.readFileSync(output, "utf8")).toBe("<main>Hello undefined</main>");
        }
        finally {
            fs.rmSync(directory, { recursive: true, force: true });
        }
    });
    it('generates a node module from an nhp file via API', () => __awaiter(void 0, void 0, void 0, function* () {
        const nhp = new NHP_1.NHP();
        instances.add(nhp);
        const moduleSource = yield nhp.genModule(path.resolve(__dirname, "comprehensive.nhp"));
        expect(typeof moduleSource).toBe("string");
        expect(moduleSource).toContain("module.exports = render;");
        expect(moduleSource).toContain('require("nhp")');
        expect(moduleSource).toContain("const sharedVmcImpl = {");
        expect(moduleSource).toContain("Object.create(sharedVmcImpl)");
        expect(moduleSource).toContain("__$each: each");
        expect(moduleSource).toContain("__$add: function");
        expect(moduleSource).toContain("__$set: function");
        expect(moduleSource).toContain("__$map: function");
        expect(moduleSource).not.toContain("async function includeTemplate");
        expect(moduleSource).not.toContain("async function resolveNamed");
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), "nhp-mod-"));
        const moduleFile = path.join(directory, "compiled-template.js");
        fs.writeFileSync(moduleFile, moduleSource, "utf8");
        try {
            const compiledModule = require(moduleFile);
            expect(typeof compiledModule).toBe("function");
            expect(Array.isArray(compiledModule.variables)).toBe(true);
            expect(compiledModule.variables).toContain("attribute");
            // Callback style
            const htmlFromCallback = yield new Promise((resolve, reject) => {
                compiledModule({
                    attribute: '"quoted"',
                    escaped: "<escaped>",
                    raw: "<raw>",
                    object: { first: "one", second: "two" }
                }, (err, html) => err ? reject(err) : resolve(html));
            });
            expect(htmlFromCallback).toContain('data-value="&quot;quoted&quot;"');
            expect(htmlFromCallback).toContain("first=one;second=two;");
            // Promise style
            const htmlFromPromise = yield compiledModule({
                attribute: "val",
                escaped: "clean",
                raw: "rawval",
                object: { a: 1 }
            });
            expect(htmlFromPromise).toContain("data-value=\"val\"");
            // Render to stream
            const stream = new stream_1.PassThrough();
            let streamedHtml = "";
            stream.on("data", (chunk) => streamedHtml += chunk.toString());
            yield compiledModule.renderToStream({
                attribute: "streamed",
                escaped: "safe",
                raw: "rawstream",
                object: { item: 1 }
            }, stream);
            expect(streamedHtml).toContain("data-value=\"streamed\"");
        }
        finally {
            fs.rmSync(directory, { recursive: true, force: true });
        }
    }));
    it('compiles a template into a node module through the CLI binary', () => {
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), "nhp-cli-js-"));
        const input = path.join(directory, "page.nhp");
        const defaultOutput = path.join(directory, "page.js");
        const customOutput = path.join(directory, "custom-output.js");
        fs.writeFileSync(input, "<header><h1>{{title}}</h1><p>{{message}}</p></header>");
        try {
            // Test default .js output with -j
            const stdoutDefault = childProcess.execFileSync(process.execPath, [path.resolve(__dirname, "../bin/nhp.js"), "-j", input], { encoding: "utf8" });
            expect(stdoutDefault.trim()).toBe(defaultOutput);
            expect(fs.existsSync(defaultOutput)).toBe(true);
            const generatedSource = fs.readFileSync(defaultOutput, "utf8");
            expect(generatedSource).toContain("const sharedVmcImpl = {");
            expect(generatedSource).toContain("Object.create(sharedVmcImpl)");
            expect(generatedSource).toContain("__$string: function");
            expect(generatedSource).not.toContain("__$each: each");
            expect(generatedSource).not.toContain("__$add: function");
            expect(generatedSource).not.toContain("__$set: function");
            expect(generatedSource).not.toContain("__$map: function");
            expect(generatedSource).not.toContain("async function includeTemplate");
            expect(generatedSource).not.toContain("async function resolveNamed");
            const modDefault = require(defaultOutput);
            expect(typeof modDefault).toBe("function");
            const renderedHtml = modDefault({ title: "My Title", message: "My Message" });
            expect(typeof renderedHtml.then).toBe("function");
            // Test custom output with --module
            const stdoutCustom = childProcess.execFileSync(process.execPath, [path.resolve(__dirname, "../bin/nhp.js"), "--module", input, customOutput], { encoding: "utf8" });
            expect(stdoutCustom.trim()).toBe(customOutput);
            expect(fs.existsSync(customOutput)).toBe(true);
            const modCustom = require(customOutput);
            expect(typeof modCustom.render).toBe("function");
            // Test with --js flag
            const customJsOutput = path.join(directory, "another.js");
            const stdoutJs = childProcess.execFileSync(process.execPath, [path.resolve(__dirname, "../bin/nhp.js"), "--js", input, customJsOutput], { encoding: "utf8" });
            expect(stdoutJs.trim()).toBe(customJsOutput);
            expect(fs.existsSync(customJsOutput)).toBe(true);
        }
        finally {
            fs.rmSync(directory, { recursive: true, force: true });
        }
    });
});
//# sourceMappingURL=tests.js.map