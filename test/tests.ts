require("source-map-support").install();
import { Template } from "../lib/Template";
import { NHP } from "../lib/NHP";
import path = require('path');
import { PassThrough } from "stream";
import childProcess = require("child_process");
import fs = require("fs");
import os = require("os");

const instances = new Set<NHP>();

function compiledTemplate(nhp: NHP, filename: string): Promise<Template> {
    instances.add(nhp);
    const template = nhp.template(path.resolve(__dirname, filename), false);
    return new Promise((resolve, reject) => {
        template.once("compiled", () => resolve(template));
        template.once("error", reject);
    });
}

function render(template: Template, locals: any): Promise<string> {
    return new Promise((resolve, reject) => {
        template.render(locals, (err, html) => err ? reject(err) : resolve(html || ""));
    });
}

function renderToStream(template: Template, locals: any): Promise<string> {
    const stream = new PassThrough();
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

    it('compiles and renders a template', async () => {
        const template = await compiledTemplate(new NHP(), "test.nhp");
        const html = await render(template, {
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
    });
    it('renders false.nhp', async () => {
        const template = await compiledTemplate(new NHP(), "false.nhp");
        await expect(render(template, {
            platform: "nodejs",
            name: false
        })).resolves.toBeDefined();
    });
    it('translates false.nhp', async () => {
        const template = await compiledTemplate(new NHP(), "false.nhp");
        await expect(render(template, {
            __: function (text: string) {
                return text.replace(/Entry/ig, "Soup");
            },
            platform: "nodejs",
            name: false
        })).resolves.toBeDefined();
    });
    it('completes an include when its compiled implementation is unavailable', async () => {
        const nhp = new NHP();
        const template = await compiledTemplate(nhp, "false.nhp");
        const includedTemplate: any = {
            _compiledScript: undefined,
            once: (event: string, listener: Function) => {
                if (event === "compiled")
                    process.nextTick(listener);
            },
            removeListener: () => undefined
        };
        (nhp as any).template = () => includedTemplate;
        (template as any)._compiledScript = (vmc: any) => vmc.__$include("child");

        await expect(render(template, {})).rejects.toThrow("Template compiled emitted, but implementation is missing");
    });
    it('inlines static includes at compile time', async () => {
        const nhp = new NHP();
        const template = await compiledTemplate(nhp, "test.nhp");
        const source = template.getSource();
        expect(source).not.toContain("__include(");
        expect(source).toContain("Footer");

        const html = await render(template, {
            platform: "nodejs",
            title: "Many people",
            entries: ["Dog"],
            html: "",
            name: false
        });
        expect(html).toContain("Footer");
    });
    it('still resolves dynamic includes at runtime', async () => {
        const nhp = new NHP();
        const template = await compiledTemplate(nhp, "dynamic-include.nhp");
        expect(template.getSource()).toContain("__$include(");

        await expect(render(template, {})).resolves.toContain("dynamic partial content");
    });
    it('renders directives, escaping, and object iteration', async () => {
        const template = await compiledTemplate(new NHP(), "comprehensive.nhp");
        const html = await render(template, {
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
    });
    it('renders asynchronous resolver values with escaping', async () => {
        const nhp = new NHP();
        nhp.installResolver("lookup", (callback: Function) => process.nextTick(() => callback(undefined, "<resolved>")));
        const template = await compiledTemplate(nhp, "test.nhp");

        await expect(render(template, {
            platform: "nodejs",
            title: "Many people",
            entries: [],
            html: "",
            name: false
        })).resolves.toContain("&lt;resolved&gt;");
    });
    it('awaits promises returned by moustache expressions', async () => {
        const filename = path.resolve(__dirname, "async-self.nhp");
        const source = await fs.promises.readFile(filename, "utf8");
        const template = await compiledTemplate(new NHP(), "async-self.nhp");

        await expect(render(template, { fs: fs.promises })).resolves.toBe(
            "<textarea>" + Template.encodeHTML(source) + "</textarea>"
        );
    });
    it('awaits promises throughout templates and generated modules', async () => {
        const filename = path.resolve(__dirname, "promises.nhp");
        const source = await fs.promises.readFile(filename, "utf8");
        const nhp = new NHP();
        const template = await compiledTemplate(nhp, "promises.nhp");

        const createLocals = () => ({
            fs: fs.promises,
            escapedPromise: Promise.resolve("<escaped>"),
            rawPromise: Promise.resolve("<strong>raw</strong>"),
            delayed: (value: any) => new Promise((resolve) => setImmediate(() => resolve(value))),
            rejected: () => Promise.reject(new Error("promised failure")),
            __: (text: string) => Promise.resolve(text.replace("translated", "TRANSLATED"))
        });
        const assertPromiseOutput = (html: string, ownSource: string) => {
            const renderedOutput = html.replace(/<textarea>[\s\S]*?<\/textarea>/, "");
            expect(html).toContain("TRANSLATED");
            expect(html).toContain("<textarea>" + Template.encodeHTML(ownSource) + "</textarea>");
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

        assertPromiseOutput(await template.render(createLocals()), source);

        const directory = fs.mkdtempSync(path.join(os.tmpdir(), "nhp-promises-"));
        const moduleFile = path.join(directory, "promises.js");
        const moduleSource = template.generateModule();
        fs.writeFileSync(moduleFile, moduleSource, "utf8");
        try {
            const generated = require(moduleFile);
            assertPromiseOutput(await generated(createLocals()), moduleSource);
        } finally {
            fs.rmSync(directory, { recursive: true, force: true });
        }
    });
    it('ends render streams after writing output', async () => {
        const template = await compiledTemplate(new NHP(), "false.nhp");
        await expect(renderToStream(template, { platform: "nodejs", name: false })).resolves.toContain("Entry 1");
    });
    it('manages constants, processors, and generated source', async () => {
        const nhp = NHP.create({ greeting: "hello" });
        nhp.assignConstants({ subject: "world" });
        nhp.setConstant("punctuation", "!");
        nhp.installProcessor("custom", () => new NHP.Instructions.Custom(() => '__out.write(greeting + " " + subject + punctuation);'));
        const template = await compiledTemplate(nhp, "custom.nhp");

        await expect(render(template, {})).resolves.toContain("hello world!");
        expect(nhp.constant("greeting")).toBe("hello");
        expect(nhp.deleteConstant("punctuation")).toBe(true);
        expect(nhp.hasConstant("punctuation")).toBe(false);
        expect(() => nhp.setConstant("greeting", "again")).toThrow("Cannot redefine constant");
        expect(() => nhp.processingInstruction("missing", "")).toThrow("No processor found");
        await expect(new Promise<string | undefined>((resolve, reject) => nhp.genSource(path.resolve(__dirname, "custom.nhp"), (err, source) => err ? reject(err) : resolve(source)))).resolves.toContain("greeting");
    });
    it('compiles a template through the CLI binary', () => {
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), "nhp-cli-"));
        const input = path.join(directory, "page.nhp");
        const output = path.join(directory, "page.html");
        fs.writeFileSync(input, "<main>Hello {{name}}</main>");

        try {
            const stdout = childProcess.execFileSync(process.execPath, [path.resolve(__dirname, "../bin/nhp.js"), input], { encoding: "utf8" });
            expect(stdout.trim()).toBe(output);
            expect(fs.readFileSync(output, "utf8")).toBe("<main>Hello undefined</main>");
        } finally {
            fs.rmSync(directory, { recursive: true, force: true });
        }
    });
    it('generates a node module from an nhp file via API', async () => {
        const nhp = new NHP();
        instances.add(nhp);
        const moduleSource = await nhp.genModule(path.resolve(__dirname, "comprehensive.nhp"));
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
            const htmlFromCallback = await new Promise<string>((resolve, reject) => {
                compiledModule({
                    attribute: '"quoted"',
                    escaped: "<escaped>",
                    raw: "<raw>",
                    object: { first: "one", second: "two" }
                }, (err: any, html: string) => err ? reject(err) : resolve(html));
            });
            expect(htmlFromCallback).toContain('data-value="&quot;quoted&quot;"');
            expect(htmlFromCallback).toContain("first=one;second=two;");

            // Promise style
            const htmlFromPromise = await compiledModule({
                attribute: "val",
                escaped: "clean",
                raw: "rawval",
                object: { a: 1 }
            });
            expect(htmlFromPromise).toContain("data-value=\"val\"");

            // Render to stream
            const stream = new PassThrough();
            let streamedHtml = "";
            stream.on("data", (chunk) => streamedHtml += chunk.toString());
            await compiledModule.renderToStream({
                attribute: "streamed",
                escaped: "safe",
                raw: "rawstream",
                object: { item: 1 }
            }, stream);
            expect(streamedHtml).toContain("data-value=\"streamed\"");
        } finally {
            fs.rmSync(directory, { recursive: true, force: true });
        }
    });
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
        } finally {
            fs.rmSync(directory, { recursive: true, force: true });
        }
    });
});
