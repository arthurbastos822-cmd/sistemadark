'use client';

import React from 'react';
import { cx } from '@/lib/format';

const SIZE_CLASSES = {
  xs: 'w-6 h-6',
  sm: 'w-8 h-8',
  md: 'w-10 h-10',
  lg: 'w-14 h-14',
  xl: 'w-20 h-20',
  '2xl': 'w-28 h-28',
};

const SIZE_TEXT = {
  xs: 'text-[8px]',
  sm: 'text-[10px]',
  md: 'text-[12px]',
  lg: 'text-[16px]',
  xl: 'text-[20px]',
  '2xl': 'text-[24px]',
};

/**
 * AgentAvatar - Exibe avatar do agente (imagem ou fallback com iniciais)
 * Props:
 * - src: URL da imagem do avatar
 * - name: Nome do agente (para fallback)
 * - role: Função do agente (para tooltip)
 * - size: xs | sm | md | lg | xl | 2xl
 * - className: Classes extras
 * - showBadge: Mostra badge de status (selected, etc.)
 * - onClick: Handler de clique
 */
export function AgentAvatar({
  src,
  name = 'Agente',
  role,
  size = 'md',
  className = '',
  showBadge = false,
  badgeText,
  badgeVariant = 'default',
  onClick,
  'aria-label': ariaLabel,
  ...props
}) {
  const hasImage = src && src !== 'auto';
  const [imageError, setImageError] = React.useState(false);

  const handleImageError = () => {
    setImageError(true);
  };
  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const handleClick = (e) => {
    if (onClick) onClick(e);
  };

  return (
    <button
      type="button"
      className={cx(
        'relative inline-flex items-center justify-center overflow-hidden rounded-full',
        'bg-neutral-800 border border-neutral-700',
        'transition-all duration-200',
        'focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 focus:ring-offset-neutral-900',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        SIZE_CLASSES[size],
        className
      )}
      onClick={handleClick}
      disabled={props.disabled}
      aria-label={ariaLabel || (role ? `${name} — ${role}` : name)}
      {...props}
    >
      {hasImage && !imageError ? (
        <img
          src={src}
          alt=""
          className="w-full h-full object-cover"
          loading="lazy"
          onError={handleImageError}
        />
      ) : (
        <span className={cx('font-medium select-none', SIZE_TEXT[size])}>
          {initials}
        </span>
      )}

      {showBadge && badgeText && (
        <span
          className={cx(
            'absolute -bottom-1 -right-1 rounded-full px-1.5 text-[9px] font-medium',
            'border-2 border-neutral-900',
            {
              'bg-green-500 text-white': badgeVariant === 'selected',
              'bg-amber-500 text-white': badgeVariant === 'pending',
              'bg-blue-500 text-white': badgeVariant === 'ai',
              'bg-neutral-600 text-white': badgeVariant === 'default',
            }
          )}
        >
          {badgeText}
        </span>
      )}

      {role && (
        <span className="sr-only">{role}</span>
      )}
    </button>
  );
}

/**
 * AgentAvatarGroup - Exibe grupo de avatares empilhados
 */
export function AgentAvatarGroup({
  avatars = [],
  maxVisible = 4,
  size = 'md',
  className = '',
  onAvatarClick,
}) {
  const visible = avatars.slice(0, maxVisible);
  const remaining = avatars.length - maxVisible;

  return (
    <div className={cx('flex -space-x-2', className)} role="group" aria-label="Avatares dos agentes">
      {visible.map((avatar, index) => (
        <AgentAvatar
          key={avatar.id || index}
          src={avatar.imageUrl}
          name={avatar.name}
          role={avatar.role}
          size={size}
          onClick={() => onAvatarClick?.(avatar)}
          style={{ zIndex: maxVisible - index }}
        />
      ))}
      {remaining > 0 && (
        <button
          type="button"
          className={cx(
            'inline-flex items-center justify-center rounded-full',
            'bg-neutral-700 border-2 border-neutral-900',
            'text-neutral-300 font-medium transition-colors',
            'hover:bg-neutral-600 focus:outline-none focus:ring-2 focus:ring-primary-500',
            SIZE_CLASSES[size],
            SIZE_TEXT[size]
          )}
          aria-label={`${remaining} agentes a mais`}
        >
          +{remaining}
        </button>
      )}
    </div>
  );
}

export default AgentAvatar;