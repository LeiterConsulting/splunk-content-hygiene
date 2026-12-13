const fs = require('fs');
const path = require('path');

// Walk emitted chunks, including concatenated and lazy modules. Do not ship
// developer dependencies, build paths or the entire installed dependency tree.
function packageRoots(compilation) {
    const roots = new Set();
    const visit = (module) => {
        const root = module.resource?.match(/^(.*[\\/]node_modules[\\/](?:@[^\\/]+[\\/])?[^\\/]+)[\\/]/)?.[1];
        if (root) roots.add(root);
        if (module.modules) {
            for (const child of module.modules) visit(child);
        }
    };
    for (const chunk of compilation.chunks) {
        for (const module of compilation.chunkGraph.getChunkModulesIterable(chunk)) visit(module);
    }
    return roots;
}

function notices(compilation) {
    // Includes the license for styled-components, absent from its npm tarball.
    const base = fs.readFileSync(path.resolve(__dirname, '../../../../THIRD_PARTY_NOTICES.txt'), 'utf8').trim();
    const groups = new Map();
    for (const root of packageRoots(compilation)) {
        const { name, version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
        const id = name + ' ' + version;
        if (base.split('\n').includes(id)) continue;
        const files = fs.readdirSync(root).filter(file => /^(license|licence|notice)(\.(txt|md))?$/i.test(file)).sort();
        if (!files.some(file => /^licen/i.test(file))) throw new Error('Missing license: ' + id);
        const terms = files.map(file => fs.readFileSync(path.join(root, file), 'utf8').trim()).join('\n\n');
        const packages = groups.get(terms) || new Set();
        packages.add(id);
        groups.set(terms, packages);
    }
    const sections = Array.from(groups, ([terms, ids]) => [...ids].sort().join('\n') + '\n\n' + terms);
    return [base, ...sections.sort()].join('\n\n----------------------------------------\n\n') + '\n';
}

module.exports = class BundledNotices {
    apply(compiler) {
        compiler.hooks.thisCompilation.tap('BundledNotices', compilation => {
            compilation.hooks.processAssets.tap({
                name: 'BundledNotices', stage: compiler.webpack.Compilation.PROCESS_ASSETS_STAGE_SUMMARIZE,
            }, () => {
                const output = path.resolve(__dirname, '../stage/THIRD_PARTY_NOTICES.txt');
                compilation.emitAsset(path.relative(compiler.outputPath, output),
                    new compiler.webpack.sources.RawSource(notices(compilation)));
            });
        });
    }
};
