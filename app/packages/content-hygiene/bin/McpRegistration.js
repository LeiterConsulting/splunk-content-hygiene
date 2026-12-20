// For hosts without App Manager tool discovery: build one create-only
// payload per tool from the same definitions. Never call MCP Server here.
const fs = require('fs');
const path = require('path');

module.exports = function registration(stage) {
    const read = file => fs.readFileSync(path.join(stage, file), 'utf8');
    const tools = read('default/tools.conf');
    const signatures = JSON.parse(read('static/tool_input_payload_signatures.json'));
    const restmap = read('default/restmap.conf');
    const field = (text, stanza, key) => {
        const section = text.split(`[${stanza}]\n`)[1]?.split('\n[')[0];
        const value = section?.split('\n').find(line => line.startsWith(`${key} = `));
        if (!value) throw new Error(`Missing ${stanza} ${key}`);
        return value.slice(key.length + 3);
    };
    for (const name of ['ch_scan_status', 'ch_find_objects', 'ch_dependencies']) {
        const tool = key => field(tools, `restmap:${name}`, key);
        const script = key => field(restmap, `script:${tool('endpoint_name')}`, key);
        if (tool('method') !== 'get' || script('match') !== `/content_hygiene/${name}` ||
            script('capability') !== 'content_hygiene_mcp_read' || script('passSystemAuth') !== 'false') {
            throw new Error('Unsafe Content Hygiene tool definition');
        }
        const inputSchema = signatures[name];
        inputSchema.required = [];
        const params = { output_mode: 'json' };
        for (const [key, property] of Object.entries(inputSchema.properties)) {
            if (property.required === 'true') inputSchema.required.push(key);
            delete property.required;
            params[key] = `$${key}$`;
        }
        const payload = {
            name, title: name.replaceAll('_', ' '), description: tool('description'), inputSchema,
            _meta: {
                external_app_id: 'content_hygiene', tags: ['content_hygiene', 'inventory'],
                execution: { type: 'api', method: 'GET', endpoint: `/services${script('match')}`, params },
            },
        };
        fs.writeFileSync(path.join(stage, 'README', `${name}.json`), JSON.stringify(payload, null, 2) + '\n');
    }
};
