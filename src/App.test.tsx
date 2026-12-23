import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { App } from './App';

describe('App scaffold', () => {
  it('renders LifeLog OS heading', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: /LifeLog OS/i })).toBeInTheDocument();
  });
});
