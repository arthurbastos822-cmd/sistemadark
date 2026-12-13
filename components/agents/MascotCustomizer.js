'use client';

import React from 'react';
import { Modal } from '@/components/system';
import { apiPut } from '@/lib/client';
import { I } from '@/components/Icons';
import {
  MASCOT_SHAPES,
  MASCOT_SHAPE_PATHS,
  MASCOT_COLORS,
  MASCOT_HATS,
  MASCOT_MUSTACHES,
  MASCOT_GLASSES,
  MASCOT_OUTFITS,
  MASCOT_EXPRESSIONS,
  autoMascotConfig,
  defaultLook,
  parseMascotConfig,
  resolveMascot,
  toneFor,
} from '@/lib/mascot';
import { AgentMascot } from './AgentMascot';

/**
 * MascotCustomizer — escolhe cor, formato, chapéu, bigode, óculos e roupa do boneco.
 * Salva em AiAgent.mascotConfig (JSON serializado).
 */

function colorToHex(color) {
  if (typeof color !== 'string') return '#D8C3D5';
  if (color.startsWith('#')) return color;
  const preset = MASCOT_COLORS.find(c => c.id === color);
  return preset ? preset.hex : '#D8C3D5';
}

function ChipRow({ label, options, value, onChange }) {
  return (
    <section className="mascot-section">
      <h4>{label}</h4>
      <div className="mascot-chips" role="group" aria-label={label}>
        {options.map(option => {
          const active = value === option.id;
          return (
            <button
              key={option.id}
              type="button"
              className={`mascot-chip ${active ? 'is-active' : ''}`}
              aria-pressed={active}
              onClick={() => onChange(option.id)}
            >
              {active && <I.check />}
              {option.label}
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function MascotCustomizer({ agent, open, onClose, onSaved }) {
  const [draft, setDraft] = React.useState(null);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState('');
  const [shuffleCount, setShuffleCount] = React.useState(0);

  React.useEffect(() => {
    if (!open || !agent) return;
    const resolved = resolveMascot(parseMascotConfig(agent.mascotConfig), agent.role, agent.id);
    setDraft({
      shape: resolved.shape,
      color: resolved.color,
      expression: resolved.expression,
      hat: resolved.hat,
      mustache: resolved.mustache,
      glasses: resolved.glasses,
      outfit: resolved.outfit,
    });
    setError('');
    setSaving(false);
    setShuffleCount(0);
  }, [open, agent]);

  if (!agent) return null;

  const set = (field, value) => setDraft(prev => ({ ...(prev || {}), [field]: value }));

  const restore = () => {
    const base = defaultLook(agent.role, agent.id);
    setDraft({ shape: base.shape, color: base.color, expression: 'neutro', hat: 'none', mustache: 'none', glasses: 'none', outfit: 'none' });
  };

  const shuffle = () => {
    const index = Math.floor(Math.random() * 97);
    const next = autoMascotConfig(`${agent.id}:${agent.role || ''}`, index, shuffleCount);
    setShuffleCount(count => count + 1);
    setDraft(next);
  };

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    setError('');
    try {
      const updated = await apiPut(`/api/agents/${agent.id}`, { mascotConfig: draft });
      onSaved?.(updated);
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Não foi possível salvar o boneco.');
    } finally {
      setSaving(false);
    }
  };

  const preview = draft || {};
  const hasAvatar = Array.isArray(agent.avatars) && agent.avatars.some(a => a.isSelected);

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title="Personalizar boneco"
      subtitle={`${agent.name}${agent.role ? ` · ${agent.role}` : ''}`}
      footer={
        <div className="mascot-editor-foot">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn" onClick={shuffle} disabled={saving}>
              <I.sparkles /> Sortear
            </button>
            <button type="button" className="btn" onClick={restore} disabled={saving}>Restaurar padrão</button>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn" onClick={onClose} disabled={saving}>Cancelar</button>
            <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>
              {saving ? 'Salvando…' : 'Salvar boneco'}
            </button>
          </div>
        </div>
      }
    >
      <div className="mascot-editor">
        <div className="mascot-editor-preview">
          <div className="agent-mascot-stage is-lg">
            <AgentMascot
              role={agent.role}
              seed={agent.id}
              config={preview}
              size={142}
              title={`Prévia do boneco de ${agent.name}`}
            />
          </div>
          <p className="mascot-editor-hint">Muda na hora. O boneco respira, pisca e olha para os lados.</p>
          {hasAvatar && (
            <p className="mascot-editor-hint is-warn">
              Este agente usa um avatar escolhido na galeria. O boneco aparece quando o avatar for removido.
            </p>
          )}
        </div>

        <div className="mascot-editor-controls">
          <section className="mascot-section">
            <h4>Cor</h4>
            <div className="mascot-swatches" role="group" aria-label="Cor do boneco">
              {MASCOT_COLORS.map(color => {
                const active = colorToHex(preview.color)?.toUpperCase() === color.hex.toUpperCase();
                return (
                  <button
                    key={color.id}
                    type="button"
                    className={`mascot-swatch ${active ? 'is-active' : ''}`}
                    style={{ '--swatch': color.hex }}
                    aria-label={color.label}
                    aria-pressed={active}
                    title={color.label}
                    onClick={() => set('color', color.id)}
                  />
                );
              })}
              <label className="mascot-swatch is-custom" title="Cor personalizada">
                <span style={{ background: colorToHex(preview.color) }} />
                <input
                  type="color"
                  value={colorToHex(preview.color)}
                  aria-label="Escolher cor personalizada"
                  onChange={event => set('color', event.target.value.toUpperCase())}
                />
              </label>
            </div>
          </section>

          <section className="mascot-section">
            <h4>Formato</h4>
            <div className="mascot-shapes" role="group" aria-label="Formato do boneco">
              {MASCOT_SHAPES.map(shape => {
                const active = preview.shape === shape.id;
                const tone = toneFor(preview.color);
                return (
                  <button
                    key={shape.id}
                    type="button"
                    className={`mascot-shape ${active ? 'is-active' : ''}`}
                    aria-pressed={active}
                    aria-label={shape.label}
                    title={shape.label}
                    onClick={() => set('shape', shape.id)}
                  >
                    <svg viewBox="0 0 100 100" aria-hidden="true">
                      <path d={MASCOT_SHAPE_PATHS[shape.id]} fill={tone.base} stroke="rgba(0,0,0,.35)" strokeWidth="3" />
                    </svg>
                  </button>
                );
              })}
            </div>
          </section>

          <ChipRow label="Expressão" options={MASCOT_EXPRESSIONS} value={preview.expression} onChange={value => set('expression', value)} />
          <ChipRow label="Chapéu" options={MASCOT_HATS} value={preview.hat} onChange={value => set('hat', value)} />
          <ChipRow label="Bigode" options={MASCOT_MUSTACHES} value={preview.mustache} onChange={value => set('mustache', value)} />
          <ChipRow label="Óculos" options={MASCOT_GLASSES} value={preview.glasses} onChange={value => set('glasses', value)} />
          <ChipRow label="Roupa" options={MASCOT_OUTFITS} value={preview.outfit} onChange={value => set('outfit', value)} />

          {error && <p className="mascot-editor-error" role="alert">{error}</p>}
        </div>
      </div>
    </Modal>
  );
}

export default MascotCustomizer;
