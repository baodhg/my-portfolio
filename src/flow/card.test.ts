import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CARD_EDGE, CARD_HEIGHT, agentStyle, cardLayout } from './card.ts';

test('the header starts and the footer ends the same distance from the card edges', () => {
  const layout = cardLayout();
  assert.equal(layout.header, CARD_EDGE);
  assert.equal(CARD_HEIGHT - (layout.footer + 44), CARD_EDGE);
  assert.equal(layout.top - (layout.header + 44), layout.footer - layout.bottom);
  assert.equal(layout.skills.y + layout.skills.height, layout.bottom);
});

test('known agents keep their name and colour; a new agent still gets a stable name and colour', () => {
  assert.deepEqual(agentStyle('claude'), { name: 'Claude Code', color: '#f0a47e' });
  assert.equal(agentStyle('agy').name, 'Antigravity');
  const fresh = agentStyle('zed-agent');
  assert.equal(fresh.name, 'Zed-agent');
  assert.equal(agentStyle('zed-agent').color, fresh.color);
  assert.match(fresh.color, /^#[0-9a-f]{6}$/);
});
