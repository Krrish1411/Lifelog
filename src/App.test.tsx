import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { App } from './App';

describe('App boot flow', () => {
  it('opens onboarding wizard when no vault header exists', async () => {
    render(<App />);
    expect(
      await screen.findByRole('heading', { name: /Welcome to LifeLog OS/i }),
    ).toBeInTheDocument();
  });
});
