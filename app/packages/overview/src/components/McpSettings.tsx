import React, { useEffect, useState } from 'react';
import { createRESTURL } from '@splunk/splunk-utils/url';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import { Card, CardBody, CardHeader, CardTitle, SpacedBlock } from '../AppStyles';
import { splunkRequest } from '../services/rest';

export function McpSettings(): React.ReactElement {
    const [status, setStatus] = useState('Checking local access…');
    useEffect(() => {
        const controller = new AbortController();
        const url = createRESTURL('content_hygiene/mcp_state', { owner: 'nobody', app: 'content_hygiene' });
        splunkRequest<{ enabled: boolean }>(`${url}?output_mode=json`,
            { cache: 'no-store', signal: controller.signal }, [200], 8000, 4096)
            .then(result => {
                if (typeof result?.enabled !== 'boolean') { throw new Error('Unverified settings'); }
                if (!controller.signal.aborted) {
                    setStatus(result.enabled ? 'On for approved apps' : 'Off — tool queries are blocked');
                }
            })
            .catch(() => {
                if (!controller.signal.aborted) { setStatus('Not verified — check the local integration configuration'); }
            });
        return () => controller.abort();
    }, []);

    return (
        <SpacedBlock>
            <Card>
                <CardHeader><CardTitle>Splunk MCP Server</CardTitle></CardHeader>
                <CardBody>
                    <p role="status"><strong>Content Hygiene access:</strong> {status}</p>
                    <p>Optional and off by default. Agents can check the saved scan, find shared objects
                        and follow direct links. They cannot run scans, read review notes or change decisions.</p>
                    <CollapsiblePanel appearance="subtle" title="How access works">
                        <p>A Splunk administrator must list approved apps and turn on access in
                            Content Hygiene’s local configuration. Enable each tool separately in Splunk MCP Server.
                            This panel checks the local setting only.</p>
                        <p>Each caller needs a Content Hygiene role, permission to run MCP tools and
                            the Content Hygiene MCP read capability. Both ends of each link must be
                            visible to the caller. Missing links do not prove an object is safe to remove.</p>
                        <p>Available tools: ch_scan_status, ch_find_objects and ch_dependencies.</p>
                    </CollapsiblePanel>
                </CardBody>
            </Card>
        </SpacedBlock>
    );
}
