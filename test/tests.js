"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
require("source-map-support").install();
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
        template.render(locals, (err, html) => err ? reject(err) : resolve(html));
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
    it('compiles and renders a template', async () => {
        const template = await compiledTemplate(new NHP_1.NHP(), "test.nhp");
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
        const template = await compiledTemplate(new NHP_1.NHP(), "false.nhp");
        await expect(render(template, {
            platform: "nodejs",
            name: false
        })).resolves.toBeDefined();
    });
    it('translates false.nhp', async () => {
        const template = await compiledTemplate(new NHP_1.NHP(), "false.nhp");
        await expect(render(template, {
            __: function (text) {
                return text.replace(/Entry/ig, "Soup");
            },
            platform: "nodejs",
            name: false
        })).resolves.toBeDefined();
    });
    it('completes an include when its compiled implementation is unavailable', async () => {
        const nhp = new NHP_1.NHP();
        const template = await compiledTemplate(nhp, "false.nhp");
        const includedTemplate = {
            _compiledScript: undefined,
            once: (event, listener) => {
                if (event === "compiled")
                    process.nextTick(listener);
            },
            removeListener: () => undefined
        };
        nhp.template = () => includedTemplate;
        template._compiledScript = (vmc, next) => vmc.__include("child", next);
        await expect(render(template, {})).resolves.toContain("Template compiled emitted, but implementation is missing");
    });
    it('renders directives, escaping, and object iteration', async () => {
        const template = await compiledTemplate(new NHP_1.NHP(), "comprehensive.nhp");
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
        const nhp = new NHP_1.NHP();
        nhp.installResolver("lookup", (callback) => process.nextTick(() => callback(undefined, "<resolved>")));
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
        const template = await compiledTemplate(new NHP_1.NHP(), "false.nhp");
        await expect(renderToStream(template, { platform: "nodejs", name: false })).resolves.toContain("Entry 1");
    });
    it('manages constants, processors, and generated source', async () => {
        const nhp = NHP_1.NHP.create({ greeting: "hello" });
        nhp.assignConstants({ subject: "world" });
        nhp.setConstant("punctuation", "!");
        nhp.installProcessor("custom", () => new NHP_1.NHP.Instructions.Custom(() => '__out.write(greeting + " " + subject + punctuation);'));
        const template = await compiledTemplate(nhp, "custom.nhp");
        await expect(render(template, {})).resolves.toContain("hello world!");
        expect(nhp.constant("greeting")).toBe("hello");
        expect(nhp.deleteConstant("punctuation")).toBe(true);
        expect(nhp.hasConstant("punctuation")).toBe(false);
        expect(() => nhp.setConstant("greeting", "again")).toThrow("Cannot redefine constant");
        expect(() => nhp.processingInstruction("missing", "")).toThrow("No processor found");
        await expect(new Promise((resolve, reject) => nhp.genSource(path.resolve(__dirname, "custom.nhp"), (err, source) => err ? reject(err) : resolve(source)))).resolves.toContain("greeting");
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
        }
        finally {
            fs.rmSync(directory, { recursive: true, force: true });
        }
    });
});
//# sourceMappingURL=tests.js.map