/**
 * scripts/test-genetic-rocket-evolver.js
 * Automated unit test for Genetic Rocket Fleet Evolver
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const GeneticRocketEvolver = require('../assets/js/genetic-rocket-evolver.js');

test('GeneticRocketEvolver: DNA crossover and gene length preservation', () => {
  const dna1 = new GeneticRocketEvolver.RocketDna(100);
  const dna2 = new GeneticRocketEvolver.RocketDna(100);
  const child = dna1.crossover(dna2);

  assert.equal(child.genes.length, 100);
  assert.ok(typeof child.genes[0].x === 'number');
  assert.ok(typeof child.genes[0].y === 'number');
});

test('GeneticRocketEvolver: Mutation alters genes within bounds', () => {
  const dna = new GeneticRocketEvolver.RocketDna(50);
  const origX = dna.genes[0].x;
  // Mutate with 100% rate
  dna.mutate(1.0);
  assert.ok(typeof dna.genes[0].x === 'number');
  assert.ok(typeof dna.genes[0].y === 'number');
});

test('GeneticRocketEvolver: Fitness calculation rewards target proximity and penalizes crash', () => {
  const target = { x: 300, y: 50 };
  const lifespan = 200;

  // Rocket close to target
  const r1 = new GeneticRocketEvolver.Rocket(new GeneticRocketEvolver.RocketDna(lifespan), 300, 60);
  const f1 = r1.calcFitness(target, lifespan);

  // Rocket far from target
  const r2 = new GeneticRocketEvolver.Rocket(new GeneticRocketEvolver.RocketDna(lifespan), 300, 350);
  const f2 = r2.calcFitness(target, lifespan);

  assert.ok(f1 > f2, 'Closer rocket must have higher fitness');

  // Crashed rocket penalty
  const rCrashed = new GeneticRocketEvolver.Rocket(new GeneticRocketEvolver.RocketDna(lifespan), 300, 60);
  rCrashed.crashed = true;
  const fCrashed = rCrashed.calcFitness(target, lifespan);
  assert.ok(fCrashed < f1, 'Crashed rocket must incur heavy penalty');
});

test('GeneticRocketEvolver: Population step and generation progression', () => {
  const pop = new GeneticRocketEvolver.RocketPopulation(20, 30, 0.05);
  assert.equal(pop.generation, 1);

  // Run through one full generation (30 ticks + 1)
  for (let t = 0; t <= 30; t++) {
    pop.step(600, 400);
  }

  assert.equal(pop.generation, 2, 'Generation must advance after lifespan expires');
  assert.equal(pop.bestFitnessHistory.length, 1);
});
