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
        (template as any)._compiledScript = (vmc: any, next: Function) => vmc.__include("child", next);

        await expect(render(template, {})).resolves.toContain("Template compiled emitted, but implementation is missing");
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
});
