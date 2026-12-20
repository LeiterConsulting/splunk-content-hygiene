import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SplunkThemeProvider } from '@splunk/themes';
import { McpSettings } from '../components/McpSettings';
import { splunkRequest } from '../services/rest';

jest.mock('../services/rest', () => ({ splunkRequest: jest.fn() }));
jest.mock('@splunk/splunk-utils/url', () => ({ createRESTURL: (path: string) => path }));

test.each(['light', 'dark'] as const)('local-only MCP gate and keyboard guidance in %s', async colorScheme => {
    jest.mocked(splunkRequest).mockResolvedValueOnce({ enabled: false });
    const user = userEvent.setup();
    render(<SplunkThemeProvider family="enterprise" colorScheme={colorScheme}><McpSettings /></SplunkThemeProvider>);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Off — tool queries are blocked'));
    expect(splunkRequest).toHaveBeenCalledWith('content_hygiene/mcp_state?output_mode=json',
        { signal: expect.any(AbortSignal), cache: 'no-store' }, [200], 8000, 4096);
    await user.tab();
    expect(screen.getByRole('button', { name: /How access works/ })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(await screen.findByText(/ch_dependencies/)).toBeVisible();
});

test.each([[true, 'On for approved apps'], [null, 'Not verified'], ['false', 'Not verified']] as const)(
    'local state %s never implies MCP Server registration', async (enabled, label) => {
        jest.mocked(splunkRequest).mockResolvedValueOnce({ enabled });
        render(<SplunkThemeProvider family="enterprise" colorScheme="light"><McpSettings /></SplunkThemeProvider>);
        await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(label));
    },
);
