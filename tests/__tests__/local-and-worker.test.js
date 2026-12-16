/**
 * SPDX-FileCopyrightText: © 2026 Javier Jimenez Shaw
 * SPDX-License-Identifier: MIT
 */

const { describe, it, beforeAll, afterAll, expect, afterEach, fail } = require('@jest/globals');

const ProjModuleFactory = require('wasm-proj/wasm/projModule.js');
globalThis.ProjModuleFactory = ProjModuleFactory;

const { Proj } = require('wasm-proj/projFunctions.js');
const { WorkerBridge } = require('wasm-proj/projBridge.js');

describe.each([[false], [true]])('basic tests', (useWorker) => {
    const msg = useWorker ? ' using worker' : ' with local proj';
    let proj;
    let bridge;

    beforeAll(async () => {
        if (useWorker){
            bridge = new WorkerBridge();
            expect(bridge).toBeTruthy();
            // Create the entry point proxy
            proj = await bridge.create_main_proxy();
            let status = await bridge.get_status();
            expect(status.registry_size).toEqual(0);
        } else {
            proj = new Proj();
        }
        await proj.init();
        if (useWorker){
            const status = await bridge.get_status();
            expect(status.registry_size).toEqual(1);
        }
    });

    afterEach(async () => {
        if (useWorker){
            const status = await bridge.get_status();
            expect(status.registry_size).toBeLessThanOrEqual(1);
        }
    });

    afterAll(async () => {
        await proj.dispose();
        if (useWorker){
            const status = await bridge.get_status();
            await bridge.close();
            expect(status.registry_size).toEqual(0);
        }
    });

    it(`proj seems to be loaded ${msg}`, () => {
        expect(proj.is_loaded()).toBeTruthy();
    });

    it(`proj_info ${msg}`, () => {
        const info = proj.proj_info();
        expect(info.major).toBeGreaterThanOrEqual(9);
    });
});

describe('worker basic tests', () => {
    let proj;
    let bridge;

    beforeAll(async () => {
        //const xhr = `${__dirname}/xhr-polyfill.js`;
        //bridge = new WorkerBridge(undefined, undefined, { polyfillPath: xhr });
        bridge = new WorkerBridge();
        // Create the entry point proxy
        proj = await bridge.create_main_proxy();
        let status = await bridge.get_status();
        expect(status.registry_size).toEqual(0);
        await proj.init();
        status = await bridge.get_status();
        expect(status.registry_size).toEqual(1);
    });

    afterEach(async () => {
        const status = await bridge.get_status();
        expect(status.registry_size).toBeLessThanOrEqual(1);
    });

    afterAll(async () => {
        await proj.dispose();
        const status = await bridge.get_status();
        await bridge.close();
        expect(status.registry_size).toEqual(0);
    });

    it('proj seems to be loaded', async () => {
        const loaded = await proj.is_loaded();
        expect(loaded).toBeTruthy();
    });

    it('proj_info', async () => {
        const info = await proj.proj_info();
        expect(info.major).toBeGreaterThanOrEqual(9);
        if (info.major === 9) {
            expect(info.minor).toBeGreaterThanOrEqual(8);
        }
        expect(info.release).toContain(info.version);
        expect(info.compilation_date).toHaveLength(24); // ISO format
    });
});
