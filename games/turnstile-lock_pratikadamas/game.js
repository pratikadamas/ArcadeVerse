(function () {
    'use strict';

    const STORAGE_KEY = 'arcadeverse_turnstile_lock_v1';
    const CANVAS_W = 960;
    const CANVAS_H = 540;

    // 14 Handcrafted Concourse-Routing Puzzles
    const STAGES = [
        {
            id: 1,
            name: 'Twin Concourse',
            quota: 18,
            surgeInterval: 12,
            surgeSize: 4,
            queueCap: 9,
            nodes: [
                { id: 'inW', type: 'entry', x: 110, y: 270, label: 'West Entry', spawnRate: 1.35, color: '#38bdf8' },
                { id: 't1', type: 'turnstile', x: 430, y: 175, label: 'T1', mode: 'FWD', rate: 2.2, spokeAngle: 0, cd: 0 },
                { id: 't2', type: 'turnstile', x: 430, y: 365, label: 'T2', mode: 'REV', rate: 2.2, spokeAngle: 0, cd: 0 },
                { id: 'outE', type: 'exit', x: 850, y: 270, label: 'East Platform', color: '#38bdf8' }
            ],
            lanes: [
                { from: 'inW', to: 't1', color: '#38bdf8' },
                { from: 'inW', to: 't2', color: '#38bdf8' },
                { from: 't1', to: 'outE', color: '#38bdf8' },
                { from: 't2', to: 'outE', color: '#38bdf8' }
            ]
        },
        {
            id: 2,
            name: 'Counterflow Ferry Lock',
            quota: 22,
            surgeInterval: 11,
            surgeSize: 4,
            queueCap: 9,
            nodes: [
                { id: 'inW', type: 'entry', x: 100, y: 170, label: 'West Dock', spawnRate: 1.8, color: '#38bdf8', target: 'outE' },
                { id: 'inE', type: 'entry', x: 860, y: 370, label: 'East Dock', spawnRate: 1.8, color: '#fbbf24', target: 'outW' },
                { id: 't1', type: 'turnstile', x: 480, y: 170, label: 'T1', mode: 'FWD', rate: 2.4, spokeAngle: 0, cd: 0 },
                { id: 't2', type: 'turnstile', x: 480, y: 370, label: 'T2', mode: 'FWD', rate: 2.4, spokeAngle: 0, cd: 0 },
                { id: 'outE', type: 'exit', x: 860, y: 170, label: 'East Berth', color: '#38bdf8' },
                { id: 'outW', type: 'exit', x: 100, y: 370, label: 'West Berth', color: '#fbbf24' }
            ],
            lanes: [
                { from: 'inW', to: 't1', color: '#38bdf8' },
                { from: 't1', to: 'outE', color: '#38bdf8' },
                { from: 'inE', to: 't2', color: '#fbbf24' },
                { from: 't2', to: 'outW', color: '#fbbf24' }
            ]
        },
        {
            id: 3,
            name: 'Sector Diverter Fork',
            quota: 24,
            surgeInterval: 10,
            surgeSize: 5,
            queueCap: 9,
            nodes: [
                { id: 'inW', type: 'entry', x: 95, y: 270, label: 'Main Gate', spawnRate: 1.15, color: '#34d399' },
                { id: 'd1', type: 'diverter', x: 300, y: 270, label: 'D1', branch: 0, branches: ['t1', 't2'] },
                { id: 't1', type: 'turnstile', x: 560, y: 155, label: 'T1', mode: 'FWD', rate: 1.8, spokeAngle: 0, cd: 0 },
                { id: 't2', type: 'turnstile', x: 560, y: 385, label: 'T2', mode: 'FWD', rate: 1.8, spokeAngle: 0, cd: 0 },
                { id: 'outE', type: 'exit', x: 860, y: 270, label: 'Central Hall', color: '#34d399' }
            ],
            lanes: [
                { from: 'inW', to: 'd1', color: '#34d399' },
                { from: 'd1', to: 't1', color: '#34d399' },
                { from: 'd1', to: 't2', color: '#34d399' },
                { from: 't1', to: 'outE', color: '#34d399' },
                { from: 't2', to: 'outE', color: '#34d399' }
            ]
        },
        {
            id: 4,
            name: 'Shared Canal Lock',
            quota: 24,
            surgeInterval: 10,
            surgeSize: 4,
            queueCap: 8,
            nodes: [
                { id: 'inW', type: 'entry', x: 95, y: 140, label: 'Barge West', spawnRate: 2.0, color: '#38bdf8', target: 'outE' },
                { id: 'inE', type: 'entry', x: 865, y: 400, label: 'Barge East', spawnRate: 2.0, color: '#f472b6', target: 'outW' },
                { id: 't1', type: 'turnstile', x: 480, y: 270, label: 'T1', mode: 'FWD', rate: 2.8, spokeAngle: 0, cd: 0 },
                { id: 'outE', type: 'exit', x: 865, y: 140, label: 'East Basin', color: '#38bdf8' },
                { id: 'outW', type: 'exit', x: 95, y: 400, label: 'West Basin', color: '#f472b6' }
            ],
            lanes: [
                { from: 'inW', to: 't1', color: '#38bdf8', dir: 'FWD' },
                { from: 't1', to: 'outE', color: '#38bdf8', dir: 'FWD' },
                { from: 'inE', to: 't1', color: '#f472b6', dir: 'REV' },
                { from: 't1', to: 'outW', color: '#f472b6', dir: 'REV' }
            ]
        },
        {
            id: 5,
            name: 'Triple Turnstile Bank',
            quota: 30,
            surgeInterval: 9.5,
            surgeSize: 5,
            queueCap: 9,
            nodes: [
                { id: 'inW', type: 'entry', x: 95, y: 270, label: 'Express Entry', spawnRate: 0.85, color: '#38bdf8' },
                { id: 'd1', type: 'diverter', x: 280, y: 270, label: 'D1', branch: 0, branches: ['t1', 'd2'] },
                { id: 'd2', type: 'diverter', x: 380, y: 360, label: 'D2', branch: 0, branches: ['t2', 't3'] },
                { id: 't1', type: 'turnstile', x: 580, y: 130, label: 'T1', mode: 'FWD', rate: 1.7, spokeAngle: 0, cd: 0 },
                { id: 't2', type: 'turnstile', x: 580, y: 270, label: 'T2', mode: 'LOCK', rate: 1.7, spokeAngle: 0, cd: 0 },
                { id: 't3', type: 'turnstile', x: 580, y: 410, label: 'T3', mode: 'FWD', rate: 1.7, spokeAngle: 0, cd: 0 },
                { id: 'outE', type: 'exit', x: 865, y: 270, label: 'Terminal E', color: '#38bdf8' }
            ],
            lanes: [
                { from: 'inW', to: 'd1', color: '#38bdf8' },
                { from: 'd1', to: 't1', color: '#38bdf8' },
                { from: 'd1', to: 'd2', color: '#38bdf8' },
                { from: 'd2', to: 't2', color: '#38bdf8' },
                { from: 'd2', to: 't3', color: '#38bdf8' },
                { from: 't1', to: 'outE', color: '#38bdf8' },
                { from: 't2', to: 'outE', color: '#38bdf8' },
                { from: 't3', to: 'outE', color: '#38bdf8' }
            ]
        },
        {
            id: 6,
            name: 'Cross-Platform Transfer',
            quota: 32,
            surgeInterval: 9.5,
            surgeSize: 5,
            queueCap: 9,
            nodes: [
                { id: 'inNW', type: 'entry', x: 100, y: 145, label: 'North Gate', spawnRate: 1.5, color: '#38bdf8', target: 'outSE' },
                { id: 'inSW', type: 'entry', x: 100, y: 395, label: 'South Gate', spawnRate: 1.5, color: '#a78bfa', target: 'outNE' },
                { id: 't1', type: 'turnstile', x: 410, y: 145, label: 'T1', mode: 'FWD', rate: 2.0, spokeAngle: 0, cd: 0 },
                { id: 't2', type: 'turnstile', x: 410, y: 395, label: 'T2', mode: 'REV', rate: 2.0, spokeAngle: 0, cd: 0 },
                { id: 't3', type: 'turnstile', x: 610, y: 270, label: 'T3', mode: 'FWD', rate: 2.8, spokeAngle: 0, cd: 0 },
                { id: 'outNE', type: 'exit', x: 860, y: 145, label: 'Upper Pier', color: '#a78bfa' },
                { id: 'outSE', type: 'exit', x: 860, y: 395, label: 'Lower Pier', color: '#38bdf8' }
            ],
            lanes: [
                { from: 'inNW', to: 't1', color: '#38bdf8' },
                { from: 't1', to: 't3', color: '#38bdf8' },
                { from: 't3', to: 'outSE', color: '#38bdf8' },
                { from: 'inSW', to: 't2', color: '#a78bfa' },
                { from: 't2', to: 't3', color: '#a78bfa' },
                { from: 't3', to: 'outNE', color: '#a78bfa' }
            ]
        },
        {
            id: 7,
            name: 'Dual-Reversible Bridge',
            quota: 34,
            surgeInterval: 9.0,
            surgeSize: 5,
            queueCap: 8,
            nodes: [
                { id: 'inW', type: 'entry', x: 95, y: 165, label: 'West Plaza', spawnRate: 1.65, color: '#34d399', target: 'outE' },
                { id: 'inE', type: 'entry', x: 865, y: 375, label: 'East Plaza', spawnRate: 1.65, color: '#fbbf24', target: 'outW' },
                { id: 't1', type: 'turnstile', x: 350, y: 270, label: 'T1', mode: 'FWD', rate: 2.6, spokeAngle: 0, cd: 0 },
                { id: 't2', type: 'turnstile', x: 610, y: 270, label: 'T2', mode: 'FWD', rate: 2.6, spokeAngle: 0, cd: 0 },
                { id: 'outE', type: 'exit', x: 865, y: 165, label: 'East Exit', color: '#34d399' },
                { id: 'outW', type: 'exit', x: 95, y: 375, label: 'West Exit', color: '#fbbf24' }
            ],
            lanes: [
                { from: 'inW', to: 't1', color: '#34d399', dir: 'FWD' },
                { from: 't1', to: 't2', color: '#94a3b8', dir: 'FWD' },
                { from: 't2', to: 'outE', color: '#34d399', dir: 'FWD' },
                { from: 'inE', to: 't2', color: '#fbbf24', dir: 'REV' },
                { from: 't2', to: 't1', color: '#94a3b8', dir: 'REV' },
                { from: 't1', to: 'outW', color: '#fbbf24', dir: 'REV' }
            ]
        },
        {
            id: 8,
            name: 'Diamond Junction',
            quota: 36,
            surgeInterval: 8.5,
            surgeSize: 6,
            queueCap: 9,
            nodes: [
                { id: 'inW', type: 'entry', x: 90, y: 270, label: 'Subway West', spawnRate: 0.85, color: '#38bdf8' },
                { id: 'd1', type: 'diverter', x: 260, y: 270, label: 'D1', branch: 0, branches: ['t1', 't2'] },
                { id: 't1', type: 'turnstile', x: 460, y: 140, label: 'T1', mode: 'FWD', rate: 1.9, spokeAngle: 0, cd: 0 },
                { id: 't2', type: 'turnstile', x: 460, y: 400, label: 'T2', mode: 'FWD', rate: 1.9, spokeAngle: 0, cd: 0 },
                { id: 'd2', type: 'diverter', x: 650, y: 270, label: 'D2', branch: 0, branches: ['t3', 't4'] },
                { id: 't3', type: 'turnstile', x: 755, y: 165, label: 'T3', mode: 'FWD', rate: 1.9, spokeAngle: 0, cd: 0 },
                { id: 't4', type: 'turnstile', x: 755, y: 375, label: 'T4', mode: 'LOCK', rate: 1.9, spokeAngle: 0, cd: 0 },
                { id: 'outE', type: 'exit', x: 880, y: 270, label: 'Grand Hall', color: '#38bdf8' }
            ],
            lanes: [
                { from: 'inW', to: 'd1', color: '#38bdf8' },
                { from: 'd1', to: 't1', color: '#38bdf8' },
                { from: 'd1', to: 't2', color: '#38bdf8' },
                { from: 't1', to: 'd2', color: '#38bdf8' },
                { from: 't2', to: 'd2', color: '#38bdf8' },
                { from: 'd2', to: 't3', color: '#38bdf8' },
                { from: 'd2', to: 't4', color: '#38bdf8' },
                { from: 't3', to: 'outE', color: '#38bdf8' },
                { from: 't4', to: 'outE', color: '#38bdf8' }
            ]
        },
        {
            id: 9,
            name: 'Harbor Lock Cascade',
            quota: 38,
            surgeInterval: 8.5,
            surgeSize: 5,
            queueCap: 8,
            nodes: [
                { id: 'in1', type: 'entry', x: 95, y: 130, label: 'Pier A', spawnRate: 1.5, color: '#38bdf8', target: 'outE' },
                { id: 'in2', type: 'entry', x: 95, y: 410, label: 'Pier B', spawnRate: 1.5, color: '#34d399', target: 'outE' },
                { id: 't1', type: 'turnstile', x: 340, y: 130, label: 'T1', mode: 'FWD', rate: 1.8, spokeAngle: 0, cd: 0 },
                { id: 't2', type: 'turnstile', x: 340, y: 410, label: 'T2', mode: 'REV', rate: 1.8, spokeAngle: 0, cd: 0 },
                { id: 't3', type: 'turnstile', x: 610, y: 270, label: 'T3', mode: 'FWD', rate: 3.1, spokeAngle: 0, cd: 0 },
                { id: 'outE', type: 'exit', x: 865, y: 270, label: 'Sea Gate', color: '#38bdf8' }
            ],
            lanes: [
                { from: 'in1', to: 't1', color: '#38bdf8' },
                { from: 'in2', to: 't2', color: '#34d399' },
                { from: 't1', to: 't3', color: '#38bdf8' },
                { from: 't2', to: 't3', color: '#34d399' },
                { from: 't3', to: 'outE', color: '#38bdf8' }
            ]
        },
        {
            id: 10,
            name: 'Rush Hour Triad',
            quota: 42,
            surgeInterval: 8.0,
            surgeSize: 6,
            queueCap: 9,
            nodes: [
                { id: 'in1', type: 'entry', x: 90, y: 135, label: 'Line 1', spawnRate: 1.5, color: '#38bdf8', target: 'out1' },
                { id: 'in2', type: 'entry', x: 90, y: 270, label: 'Line 2', spawnRate: 1.5, color: '#fbbf24', target: 'out2' },
                { id: 'in3', type: 'entry', x: 90, y: 405, label: 'Line 3', spawnRate: 1.5, color: '#a78bfa', target: 'out3' },
                { id: 't1', type: 'turnstile', x: 460, y: 135, label: 'T1', mode: 'LOCK', rate: 1.9, spokeAngle: 0, cd: 0 },
                { id: 't2', type: 'turnstile', x: 460, y: 270, label: 'T2', mode: 'FWD', rate: 1.9, spokeAngle: 0, cd: 0 },
                { id: 't3', type: 'turnstile', x: 460, y: 405, label: 'T3', mode: 'REV', rate: 1.9, spokeAngle: 0, cd: 0 },
                { id: 'out1', type: 'exit', x: 865, y: 135, label: 'Track 1', color: '#38bdf8' },
                { id: 'out2', type: 'exit', x: 865, y: 270, label: 'Track 2', color: '#fbbf24' },
                { id: 'out3', type: 'exit', x: 865, y: 405, label: 'Track 3', color: '#a78bfa' }
            ],
            lanes: [
                { from: 'in1', to: 't1', color: '#38bdf8' },
                { from: 't1', to: 'out1', color: '#38bdf8' },
                { from: 'in2', to: 't2', color: '#fbbf24' },
                { from: 't2', to: 'out2', color: '#fbbf24' },
                { from: 'in3', to: 't3', color: '#a78bfa' },
                { from: 't3', to: 'out3', color: '#a78bfa' }
            ]
        },
        {
            id: 11,
            name: 'Tidal Sluice Exchange',
            quota: 44,
            surgeInterval: 8.0,
            surgeSize: 6,
            queueCap: 8,
            nodes: [
                { id: 'inW', type: 'entry', x: 95, y: 150, label: 'West Canal', spawnRate: 1.4, color: '#38bdf8', target: 'outE' },
                { id: 'inE', type: 'entry', x: 865, y: 390, label: 'East Canal', spawnRate: 1.4, color: '#f472b6', target: 'outW' },
                { id: 'd1', type: 'diverter', x: 280, y: 270, label: 'D1', branch: 0, branches: ['t1', 't2'] },
                { id: 't1', type: 'turnstile', x: 480, y: 150, label: 'T1', mode: 'FWD', rate: 2.3, spokeAngle: 0, cd: 0 },
                { id: 't2', type: 'turnstile', x: 480, y: 390, label: 'T2', mode: 'REV', rate: 2.3, spokeAngle: 0, cd: 0 },
                { id: 'outE', type: 'exit', x: 865, y: 150, label: 'East Lock', color: '#38bdf8' },
                { id: 'outW', type: 'exit', x: 95, y: 390, label: 'West Lock', color: '#f472b6' }
            ],
            lanes: [
                { from: 'inW', to: 'd1', color: '#38bdf8', dir: 'FWD' },
                { from: 'd1', to: 't1', color: '#38bdf8', dir: 'FWD' },
                { from: 'd1', to: 't2', color: '#38bdf8', dir: 'FWD' },
                { from: 't1', to: 'outE', color: '#38bdf8', dir: 'FWD' },
                { from: 't2', to: 'outE', color: '#38bdf8', dir: 'FWD' },
                { from: 'inE', to: 't2', color: '#f472b6', dir: 'REV' },
                { from: 't2', to: 'outW', color: '#f472b6', dir: 'REV' }
            ]
        },
        {
            id: 12,
            name: 'Quad-Gate Concourse',
            quota: 48,
            surgeInterval: 7.5,
            surgeSize: 6,
            queueCap: 9,
            nodes: [
                { id: 'inW', type: 'entry', x: 90, y: 270, label: 'Metro Hub', spawnRate: 0.72, color: '#34d399' },
                { id: 'd1', type: 'diverter', x: 250, y: 270, label: 'D1', branch: 0, branches: ['d2', 'd3'] },
                { id: 'd2', type: 'diverter', x: 390, y: 165, label: 'D2', branch: 0, branches: ['t1', 't2'] },
                { id: 'd3', type: 'diverter', x: 390, y: 375, label: 'D3', branch: 0, branches: ['t3', 't4'] },
                { id: 't1', type: 'turnstile', x: 610, y: 105, label: 'T1', mode: 'FWD', rate: 1.6, spokeAngle: 0, cd: 0 },
                { id: 't2', type: 'turnstile', x: 610, y: 215, label: 'T2', mode: 'LOCK', rate: 1.6, spokeAngle: 0, cd: 0 },
                { id: 't3', type: 'turnstile', x: 610, y: 325, label: 'T3', mode: 'FWD', rate: 1.6, spokeAngle: 0, cd: 0 },
                { id: 't4', type: 'turnstile', x: 610, y: 435, label: 'T4', mode: 'REV', rate: 1.6, spokeAngle: 0, cd: 0 },
                { id: 'outE', type: 'exit', x: 870, y: 270, label: 'Skybridge', color: '#34d399' }
            ],
            lanes: [
                { from: 'inW', to: 'd1', color: '#34d399' },
                { from: 'd1', to: 'd2', color: '#34d399' },
                { from: 'd1', to: 'd3', color: '#34d399' },
                { from: 'd2', to: 't1', color: '#34d399' },
                { from: 'd2', to: 't2', color: '#34d399' },
                { from: 'd3', to: 't3', color: '#34d399' },
                { from: 'd3', to: 't4', color: '#34d399' },
                { from: 't1', to: 'outE', color: '#34d399' },
                { from: 't2', to: 'outE', color: '#34d399' },
                { from: 't3', to: 'outE', color: '#34d399' },
                { from: 't4', to: 'outE', color: '#34d399' }
            ]
        },
        {
            id: 13,
            name: 'Twin Surge Bottleneck',
            quota: 52,
            surgeInterval: 7.0,
            surgeSize: 7,
            queueCap: 9,
            nodes: [
                { id: 'in1', type: 'entry', x: 95, y: 145, label: 'North Surge', spawnRate: 1.2, color: '#38bdf8', target: 'outE' },
                { id: 'in2', type: 'entry', x: 95, y: 395, label: 'South Surge', spawnRate: 1.2, color: '#fbbf24', target: 'outE' },
                { id: 't1', type: 'turnstile', x: 350, y: 145, label: 'T1', mode: 'FWD', rate: 2.1, spokeAngle: 0, cd: 0 },
                { id: 't2', type: 'turnstile', x: 350, y: 395, label: 'T2', mode: 'FWD', rate: 2.1, spokeAngle: 0, cd: 0 },
                { id: 'd1', type: 'diverter', x: 520, y: 270, label: 'D1', branch: 0, branches: ['t3', 't4'] },
                { id: 't3', type: 'turnstile', x: 690, y: 175, label: 'T3', mode: 'FWD', rate: 2.0, spokeAngle: 0, cd: 0 },
                { id: 't4', type: 'turnstile', x: 690, y: 365, label: 'T4', mode: 'LOCK', rate: 2.0, spokeAngle: 0, cd: 0 },
                { id: 'outE', type: 'exit', x: 870, y: 270, label: 'Central Pier', color: '#38bdf8' }
            ],
            lanes: [
                { from: 'in1', to: 't1', color: '#38bdf8' },
                { from: 'in2', to: 't2', color: '#fbbf24' },
                { from: 't1', to: 'd1', color: '#38bdf8' },
                { from: 't2', to: 'd1', color: '#fbbf24' },
                { from: 'd1', to: 't3', color: '#38bdf8' },
                { from: 'd1', to: 't4', color: '#fbbf24' },
                { from: 't3', to: 'outE', color: '#38bdf8' },
                { from: 't4', to: 'outE', color: '#fbbf24' }
            ]
        },
        {
            id: 14,
            name: 'Grand Central Terminal',
            quota: 60,
            surgeInterval: 6.8,
            surgeSize: 7,
            queueCap: 9,
            nodes: [
                { id: 'inNW', type: 'entry', x: 90, y: 135, label: 'West Upper', spawnRate: 1.35, color: '#38bdf8', target: 'outE' },
                { id: 'inSW', type: 'entry', x: 90, y: 405, label: 'West Lower', spawnRate: 1.35, color: '#34d399', target: 'outE' },
                { id: 'inSE', type: 'entry', x: 870, y: 425, label: 'East Ferry', spawnRate: 1.9, color: '#f472b6', target: 'outW' },
                { id: 't1', type: 'turnstile', x: 330, y: 135, label: 'T1', mode: 'FWD', rate: 2.0, spokeAngle: 0, cd: 0 },
                { id: 't2', type: 'turnstile', x: 330, y: 405, label: 'T2', mode: 'REV', rate: 2.0, spokeAngle: 0, cd: 0 },
                { id: 'd1', type: 'diverter', x: 500, y: 240, label: 'D1', branch: 0, branches: ['t3', 't4'] },
                { id: 't3', type: 'turnstile', x: 675, y: 135, label: 'T3', mode: 'FWD', rate: 2.2, spokeAngle: 0, cd: 0 },
                { id: 't4', type: 'turnstile', x: 675, y: 315, label: 'T4', mode: 'FWD', rate: 2.2, spokeAngle: 0, cd: 0 },
                { id: 't5', type: 'turnstile', x: 480, y: 425, label: 'T5', mode: 'FWD', rate: 2.2, spokeAngle: 0, cd: 0 },
                { id: 'outE', type: 'exit', x: 870, y: 205, label: 'Main Concourse', color: '#38bdf8' },
                { id: 'outW', type: 'exit', x: 90, y: 270, label: 'Ferry Terminal', color: '#f472b6' }
            ],
            lanes: [
                { from: 'inNW', to: 't1', color: '#38bdf8', dir: 'FWD' },
                { from: 'inSW', to: 't2', color: '#34d399', dir: 'FWD' },
                { from: 't1', to: 'd1', color: '#38bdf8', dir: 'FWD' },
                { from: 't2', to: 'd1', color: '#34d399', dir: 'FWD' },
                { from: 'd1', to: 't3', color: '#38bdf8', dir: 'FWD' },
                { from: 'd1', to: 't4', color: '#34d399', dir: 'FWD' },
                { from: 't3', to: 'outE', color: '#38bdf8', dir: 'FWD' },
                { from: 't4', to: 'outE', color: '#34d399', dir: 'FWD' },
                { from: 'inSE', to: 't5', color: '#f472b6', dir: 'REV' },
                { from: 't5', to: 'outW', color: '#f472b6', dir: 'REV' }
            ]
        }
    ];

    function loadProgress() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return { unlocked: 1, cleared: [] };
            const parsed = JSON.parse(raw);
            return {
                unlocked: parsed.unlocked || 1,
                cleared: Array.isArray(parsed.cleared) ? parsed.cleared : []
            };
        } catch (_) {
            return { unlocked: 1, cleared: [] };
        }
    }

    function saveProgress(progress) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
        } catch (_) {}
    }

    const canvas = document.getElementById('tl-canvas');
    const ctx = canvas.getContext('2d');

    let progress = loadProgress();
    let currentStageIdx = 0;
    let state = null;
    let paused = false;
    let lastTime = 0;

    function cloneStage(stage) {
        const nodes = stage.nodes.map(function (n) {
            return Object.assign({}, n, {
                branches: n.branches ? n.branches.slice() : null,
                spawnTimer: 0.4,
                queueCount: 0,
                targetSpokeAngle: n.spokeAngle || 0
            });
        });
        const nodeMap = {};
        nodes.forEach(function (n) { nodeMap[n.id] = n; });

        return {
            stage: stage,
            nodes: nodes,
            nodeMap: nodeMap,
            lanes: stage.lanes.slice(),
            agents: [],
            routed: 0,
            surgeTimer: stage.surgeInterval,
            bypassActive: 0,
            bypassCooldown: 0,
            congestionRatio: 0,
            overloadTimer: 0,
            status: 'playing',
            nextAgentId: 1
        };
    }

    function loadStage(idx) {
        currentStageIdx = Math.max(0, Math.min(STAGES.length - 1, idx));
        state = cloneStage(STAGES[currentStageIdx]);
        paused = false;

        document.getElementById('tl-stage-title').textContent =
            'Stage ' + state.stage.id + ': ' + state.stage.name;
        document.getElementById('tl-overlay').classList.add('tl-hidden');
        document.getElementById('tl-pause-label').textContent = 'Pause';
        updateHud();
        renderLevelGrid();
    }

    function getOutgoingLanes(fromId, agent) {
        const node = state.nodeMap[fromId];
        if (!node) return [];
        const all = state.lanes.filter(function (l) { return l.from === fromId; });
        if (node.type === 'diverter' && node.branches && node.branches.length > 0) {
            const chosenTo = node.branches[node.branch % node.branches.length];
            const match = all.filter(function (l) { return l.to === chosenTo; });
            if (match.length > 0) return match;
        }
        if (agent && agent.target) {
            // Prefer lane matching agent color/direction when multiple exist
            const matching = all.filter(function (l) {
                return !l.dir || l.dir === agent.flowDir;
            });
            if (matching.length > 0) return matching;
        }
        return all;
    }

    function spawnAgent(entryNode) {
        const flowDir = entryNode.x > CANVAS_W * 0.5 ? 'REV' : 'FWD';
        const agent = {
            id: state.nextAgentId++,
            fromId: entryNode.id,
            toId: null,
            progress: 0,
            speed: 145 + (state.nextAgentId % 3) * 12,
            color: entryNode.color || '#38bdf8',
            target: entryNode.target || null,
            flowDir: flowDir,
            laneDir: flowDir,
            waiting: false
        };
        const out = getOutgoingLanes(entryNode.id, agent);
        if (out.length === 0) return;
        const pick = out[state.nextAgentId % out.length];
        agent.toId = pick.to;
        agent.laneDir = pick.dir || flowDir;
        state.agents.push(agent);
    }

    function toggleNode(node) {
        if (!node || state.status !== 'playing') return;
        if (node.type === 'turnstile') {
            if (node.mode === 'FWD') node.mode = 'REV';
            else if (node.mode === 'REV') node.mode = 'LOCK';
            else node.mode = 'FWD';
        } else if (node.type === 'diverter') {
            node.branch = (node.branch + 1) % node.branches.length;
        }
    }

    function activateBypass() {
        if (!state || state.status !== 'playing') return;
        if (state.bypassActive > 0 || state.bypassCooldown > 0) return;
        state.bypassActive = 4.5;
        state.bypassCooldown = 14.0;
    }

    function canPassTurnstile(node, agent) {
        if (state.bypassActive > 0) return true;
        if (node.mode === 'LOCK') return false;
        if (node.cd > 0) return false;
        const reqDir = agent.laneDir || agent.flowDir || 'FWD';
        return node.mode === reqDir;
    }

    function updateSimulation(dt) {
        if (paused || state.status !== 'playing') return;

        if (state.bypassActive > 0) {
            state.bypassActive = Math.max(0, state.bypassActive - dt);
        } else if (state.bypassCooldown > 0) {
            state.bypassCooldown = Math.max(0, state.bypassCooldown - dt);
        }

        // Update turnstile cooldowns and smooth spoke animations
        for (let i = 0; i < state.nodes.length; i++) {
            const n = state.nodes[i];
            n.queueCount = 0;
            if (n.type === 'turnstile') {
                if (n.cd > 0) n.cd = Math.max(0, n.cd - dt);
                n.spokeAngle += (n.targetSpokeAngle - n.spokeAngle) * Math.min(1, dt * 14);
            }
        }

        // Entry spawning & Peak-Surge wave timer
        const entries = state.nodes.filter(function (n) { return n.type === 'entry'; });
        for (let i = 0; i < entries.length; i++) {
            const e = entries[i];
            e.spawnTimer -= dt;
            if (e.spawnTimer <= 0) {
                e.spawnTimer = e.spawnRate;
                spawnAgent(e);
            }
        }

        state.surgeTimer -= dt;
        if (state.surgeTimer <= 0) {
            state.surgeTimer = state.stage.surgeInterval;
            for (let s = 0; s < state.stage.surgeSize; s++) {
                const targetEntry = entries[s % entries.length];
                if (targetEntry) spawnAgent(targetEntry);
            }
        }

        // Move agents along lanes
        const remaining = [];
        for (let i = 0; i < state.agents.length; i++) {
            const a = state.agents[i];
            const fromNode = state.nodeMap[a.fromId];
            const toNode = state.nodeMap[a.toId];
            if (!fromNode || !toNode) continue;

            const dist = Math.max(1, Math.hypot(toNode.x - fromNode.x, toNode.y - fromNode.y));
            const stepProg = (a.speed * dt) / dist;

            if (a.progress < 0.86) {
                a.progress = Math.min(0.86, a.progress + stepProg);
                a.waiting = false;
                remaining.push(a);
                continue;
            }

            if (toNode.type === 'exit') {
                a.progress += stepProg;
                if (a.progress >= 1.0) {
                    state.routed++;
                    if (state.routed >= state.stage.quota) {
                        state.status = 'won';
                        onStageWin();
                    }
                } else {
                    remaining.push(a);
                }
                continue;
            }

            if (toNode.type === 'diverter') {
                a.progress += stepProg;
                if (a.progress >= 1.0) {
                    const out = getOutgoingLanes(toNode.id, a);
                    if (out.length > 0) {
                        const chosen = out[0];
                        a.fromId = toNode.id;
                        a.toId = chosen.to;
                        a.laneDir = chosen.dir || a.flowDir;
                        a.progress = 0;
                    }
                }
                remaining.push(a);
                continue;
            }

            if (toNode.type === 'turnstile') {
                if (canPassTurnstile(toNode, a)) {
                    toNode.cd = (state.bypassActive > 0 ? 0.35 : 1.0) / toNode.rate;
                    toNode.targetSpokeAngle += (toNode.mode === 'REV' ? -1 : 1) * (Math.PI * 0.5);

                    const out = getOutgoingLanes(toNode.id, a);
                    if (out.length > 0) {
                        const chosen = out[a.id % out.length];
                        a.fromId = toNode.id;
                        a.toId = chosen.to;
                        a.laneDir = chosen.dir || a.flowDir;
                        a.progress = 0;
                        a.waiting = false;
                        remaining.push(a);
                    }
                } else {
                    a.waiting = true;
                    toNode.queueCount++;
                    remaining.push(a);
                }
            }
        }
        state.agents = remaining;

        // Evaluate bottleneck congestion
        let maxQ = 0;
        for (let i = 0; i < state.nodes.length; i++) {
            if (state.nodes[i].queueCount > maxQ) maxQ = state.nodes[i].queueCount;
        }
        state.congestionRatio = Math.min(1, maxQ / state.stage.queueCap);

        if (maxQ >= state.stage.queueCap) {
            state.overloadTimer += dt;
            if (state.overloadTimer >= 2.2) {
                state.status = 'lost';
                onStageLose();
            }
        } else {
            state.overloadTimer = Math.max(0, state.overloadTimer - dt * 0.8);
        }
    }

    function onStageWin() {
        if (!progress.cleared.includes(state.stage.id)) {
            progress.cleared.push(state.stage.id);
        }
        if (state.stage.id >= progress.unlocked && state.stage.id < STAGES.length) {
            progress.unlocked = state.stage.id + 1;
        }
        saveProgress(progress);

        document.getElementById('tl-overlay-title').textContent = 'Stage ' + state.stage.id + ' Cleared';
        document.getElementById('tl-overlay-desc').textContent =
            'Routed ' + state.routed + ' agents without concourse gridlock.';
        const nextBtn = document.getElementById('tl-next-btn');
        nextBtn.classList.toggle('tl-hidden', currentStageIdx >= STAGES.length - 1);
        document.getElementById('tl-overlay').classList.remove('tl-hidden');
        renderLevelGrid();
    }

    function onStageLose() {
        document.getElementById('tl-overlay-title').textContent = 'Platform Gridlock';
        document.getElementById('tl-overlay-desc').textContent =
            'Queue capacity exceeded at a turnstile bottleneck. Flip ratchets or trigger Bypass earlier.';
        document.getElementById('tl-next-btn').classList.add('tl-hidden');
        document.getElementById('tl-overlay').classList.remove('tl-hidden');
    }

    function updateHud() {
        document.getElementById('tl-routed').textContent = state.routed + ' / ' + state.stage.quota;
        document.getElementById('tl-surge').textContent = state.surgeTimer.toFixed(1) + 's';
        document.getElementById('tl-congestion').textContent = Math.round(state.congestionRatio * 100) + '%';

        const bypassBtn = document.getElementById('tl-bypass-btn');
        const bypassLbl = document.getElementById('tl-bypass-label');
        if (state.bypassActive > 0) {
            bypassBtn.classList.add('active');
            bypassLbl.textContent = 'Bypass ' + state.bypassActive.toFixed(1) + 's';
        } else if (state.bypassCooldown > 0) {
            bypassBtn.classList.remove('active');
            bypassLbl.textContent = 'Wait ' + Math.ceil(state.bypassCooldown) + 's';
        } else {
            bypassBtn.classList.remove('active');
            bypassLbl.textContent = 'Bypass Ready';
        }
    }

    function drawArrow(x1, y1, x2, y2, dir, color) {
        const mx = (x1 + x2) * 0.5;
        const my = (y1 + y2) * 0.5;
        const ang = Math.atan2(y2 - y1, x2 - x1) + (dir === 'REV' ? Math.PI : 0);
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(ang);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(7, 0);
        ctx.lineTo(-5, -4);
        ctx.lineTo(-5, 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }

    function render() {
        ctx.fillStyle = '#070b14';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

        // Concourse floor grid
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
        ctx.lineWidth = 1;
        for (let gx = 0; gx < CANVAS_W; gx += 40) {
            ctx.beginPath();
            ctx.moveTo(gx, 0);
            ctx.lineTo(gx, CANVAS_H);
            ctx.stroke();
        }
        for (let gy = 0; gy < CANVAS_H; gy += 40) {
            ctx.beginPath();
            ctx.moveTo(0, gy);
            ctx.lineTo(CANVAS_W, gy);
            ctx.stroke();
        }

        // Draw lanes
        for (let i = 0; i < state.lanes.length; i++) {
            const l = state.lanes[i];
            const a = state.nodeMap[l.from];
            const b = state.nodeMap[l.to];
            if (!a || !b) continue;

            ctx.strokeStyle = 'rgba(30, 41, 59, 0.95)';
            ctx.lineWidth = 14;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();

            ctx.strokeStyle = (l.color || '#38bdf8') + '44';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();

            drawArrow(a.x, a.y, b.x, b.y, 'FWD', (l.color || '#38bdf8') + 'aa');
        }

        // Draw agents
        for (let i = 0; i < state.agents.length; i++) {
            const ag = state.agents[i];
            const a = state.nodeMap[ag.fromId];
            const b = state.nodeMap[ag.toId];
            if (!a || !b) continue;

            // Offset waiting agents slightly so queues stack visibly
            let prog = ag.progress;
            if (ag.waiting) {
                prog = Math.max(0.25, 0.86 - (ag.id % 6) * 0.075);
            }
            const x = a.x + (b.x - a.x) * prog;
            const y = a.y + (b.y - a.y) * prog;

            ctx.beginPath();
            ctx.arc(x, y, 6.5, 0, Math.PI * 2);
            ctx.fillStyle = ag.waiting ? '#fb7185' : ag.color;
            ctx.fill();
            ctx.strokeStyle = '#f8fafc';
            ctx.lineWidth = 1.2;
            ctx.stroke();
        }

        // Draw nodes (entries, exits, diverters, revolving turnstiles)
        let turnstileIdx = 0;
        for (let i = 0; i < state.nodes.length; i++) {
            const n = state.nodes[i];
            if (n.type === 'entry' || n.type === 'exit') {
                ctx.fillStyle = n.type === 'entry' ? '#0f172a' : '#052e16';
                ctx.strokeStyle = n.color || '#38bdf8';
                ctx.lineWidth = 2.2;
                ctx.beginPath();
                ctx.roundRect(n.x - 42, n.y - 22, 84, 44, 10);
                ctx.fill();
                ctx.stroke();

                ctx.fillStyle = '#f8fafc';
                ctx.font = 'bold 11px ui-sans-serif, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText(n.label, n.x, n.y + 4);
            } else if (n.type === 'diverter') {
                turnstileIdx++;
                ctx.save();
                ctx.translate(n.x, n.y);
                ctx.rotate(Math.PI / 4);
                ctx.fillStyle = '#1e293b';
                ctx.strokeStyle = '#a78bfa';
                ctx.lineWidth = 2.4;
                ctx.fillRect(-18, -18, 36, 36);
                ctx.strokeRect(-18, -18, 36, 36);
                ctx.restore();

                // Highlight active branch line
                const targetId = n.branches[n.branch % n.branches.length];
                const tNode = state.nodeMap[targetId];
                if (tNode) {
                    const ang = Math.atan2(tNode.y - n.y, tNode.x - n.x);
                    ctx.strokeStyle = '#a78bfa';
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.moveTo(n.x, n.y);
                    ctx.lineTo(n.x + Math.cos(ang) * 32, n.y + Math.sin(ang) * 32);
                    ctx.stroke();
                }

                ctx.fillStyle = '#e2e8f0';
                ctx.font = 'bold 11px ui-monospace, monospace';
                ctx.textAlign = 'center';
                ctx.fillText('[' + turnstileIdx + '] ' + n.label, n.x, n.y - 28);
            } else if (n.type === 'turnstile') {
                turnstileIdx++;
                const qRatio = n.queueCount / state.stage.queueCap;
                const ringColor = state.bypassActive > 0
                    ? '#34d399'
                    : (n.mode === 'LOCK' ? '#f43f5e' : (n.mode === 'FWD' ? '#38bdf8' : '#fbbf24'));

                // Queue warning halo
                if (n.queueCount > 0) {
                    ctx.beginPath();
                    ctx.arc(n.x, n.y, 32, 0, Math.PI * 2 * Math.min(1, qRatio));
                    ctx.strokeStyle = qRatio > 0.7 ? '#f43f5e' : '#f59e0b';
                    ctx.lineWidth = 4;
                    ctx.stroke();
                }

                ctx.beginPath();
                ctx.arc(n.x, n.y, 24, 0, Math.PI * 2);
                ctx.fillStyle = '#0f172a';
                ctx.fill();
                ctx.strokeStyle = ringColor;
                ctx.lineWidth = 2.6;
                ctx.stroke();

                // Revolving 4-spoke turnstile wheel
                ctx.save();
                ctx.translate(n.x, n.y);
                ctx.rotate(n.spokeAngle);
                ctx.strokeStyle = '#e2e8f0';
                ctx.lineWidth = 2.4;
                for (let s = 0; s < 4; s++) {
                    const a = (s * Math.PI) / 2;
                    ctx.beginPath();
                    ctx.moveTo(0, 0);
                    ctx.lineTo(Math.cos(a) * 18, Math.sin(a) * 18);
                    ctx.stroke();
                }
                ctx.restore();

                ctx.fillStyle = ringColor;
                ctx.font = 'bold 11px ui-monospace, monospace';
                ctx.textAlign = 'center';
                const modeTxt = state.bypassActive > 0 ? 'BYPASS' : n.mode;
                ctx.fillText('[' + turnstileIdx + '] ' + n.label + ' ' + modeTxt, n.x, n.y - 34);

                if (n.queueCount > 0) {
                    ctx.fillStyle = qRatio > 0.7 ? '#fda4af' : '#cbd5e1';
                    ctx.fillText('Q:' + n.queueCount + '/' + state.stage.queueCap, n.x, n.y + 42);
                }
            }
        }
    }

    function renderLevelGrid() {
        const grid = document.getElementById('tl-levels-grid');
        grid.innerHTML = '';
        for (let i = 0; i < STAGES.length; i++) {
            const st = STAGES[i];
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'tl-level-tile';
            if (i === currentStageIdx) btn.classList.add('current');
            if (progress.cleared.includes(st.id)) btn.classList.add('cleared');
            btn.innerHTML =
                '<span class="tl-level-num">Stage ' + st.id + '</span>' +
                '<span class="tl-level-name">' + st.name + '</span>';
            btn.addEventListener('click', (function (idx) {
                return function () {
                    loadStage(idx);
                    document.getElementById('tl-levels-modal').classList.add('tl-hidden');
                };
            }(i)));
            grid.appendChild(btn);
        }
    }

    canvas.addEventListener('click', function (ev) {
        if (!state || state.status !== 'playing') return;
        const rect = canvas.getBoundingClientRect();
        const sx = (ev.clientX - rect.left) * (CANVAS_W / rect.width);
        const sy = (ev.clientY - rect.top) * (CANVAS_H / rect.height);

        for (let i = 0; i < state.nodes.length; i++) {
            const n = state.nodes[i];
            if (n.type !== 'turnstile' && n.type !== 'diverter') continue;
            if (Math.hypot(sx - n.x, sy - n.y) <= 32) {
                toggleNode(n);
                break;
            }
        }
    });

    window.addEventListener('keydown', function (ev) {
        if (ev.key >= '1' && ev.key <= '8') {
            const targetIdx = parseInt(ev.key, 10) - 1;
            const interactive = state.nodes.filter(function (n) {
                return n.type === 'turnstile' || n.type === 'diverter';
            });
            if (interactive[targetIdx]) toggleNode(interactive[targetIdx]);
        } else if (ev.key === 'b' || ev.key === 'B') {
            activateBypass();
        } else if (ev.key === ' ') {
            ev.preventDefault();
            paused = !paused;
            document.getElementById('tl-pause-label').textContent = paused ? 'Resume' : 'Pause';
        } else if (ev.key === 'r' || ev.key === 'R') {
            loadStage(currentStageIdx);
        } else if (ev.key === 'h' || ev.key === 'H') {
            document.getElementById('tl-help-modal').classList.toggle('tl-hidden');
        }
    });

    document.getElementById('tl-bypass-btn').addEventListener('click', activateBypass);
    document.getElementById('tl-pause-btn').addEventListener('click', function () {
        paused = !paused;
        document.getElementById('tl-pause-label').textContent = paused ? 'Resume' : 'Pause';
    });
    document.getElementById('tl-reset-btn').addEventListener('click', function () {
        loadStage(currentStageIdx);
    });
    document.getElementById('tl-retry-btn').addEventListener('click', function () {
        loadStage(currentStageIdx);
    });
    document.getElementById('tl-next-btn').addEventListener('click', function () {
        loadStage(currentStageIdx + 1);
    });
    document.getElementById('tl-help-btn').addEventListener('click', function () {
        document.getElementById('tl-help-modal').classList.remove('tl-hidden');
    });
    document.getElementById('tl-help-close').addEventListener('click', function () {
        document.getElementById('tl-help-modal').classList.add('tl-hidden');
    });
    document.getElementById('tl-levels-btn').addEventListener('click', function () {
        renderLevelGrid();
        document.getElementById('tl-levels-modal').classList.remove('tl-hidden');
    });
    document.getElementById('tl-levels-close').addEventListener('click', function () {
        document.getElementById('tl-levels-modal').classList.add('tl-hidden');
    });

    function frame(now) {
        const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
        lastTime = now;
        updateSimulation(dt);
        updateHud();
        render();
        requestAnimationFrame(frame);
    }

    loadStage(0);
    requestAnimationFrame(frame);
}());
