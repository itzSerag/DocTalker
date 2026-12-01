import { BlockList, isIP } from 'node:net';
import { lookup } from 'node:dns';
import { Agent as HttpAgent } from 'node:http';
import { Agent as HttpsAgent } from 'node:https';
import AppError from './appError';

const blocked = new BlockList();
for (const [address, prefix] of [
    ['0.0.0.0', 8],
    ['10.0.0.0', 8],
    ['100.64.0.0', 10],
    ['127.0.0.0', 8],
    ['169.254.0.0', 16],
    ['172.16.0.0', 12],
    ['192.168.0.0', 16],
    ['192.0.0.0', 24],
    ['192.0.2.0', 24],
    ['198.18.0.0', 15],
    ['198.51.100.0', 24],
    ['203.0.113.0', 24],
    ['224.0.0.0', 4],
    ['240.0.0.0', 4],
] as const)
    blocked.addSubnet(address, prefix, 'ipv4');
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');
blocked.addSubnet('2001::', 23, 'ipv6');
blocked.addSubnet('2001:db8::', 32, 'ipv6');
blocked.addSubnet('2002::', 16, 'ipv6');

export function isPublicAddress(address: string): boolean {
    const family = isIP(address);
    return family === 4
        ? !blocked.check(address, 'ipv4')
        : family === 6 && globalV6.check(address, 'ipv6') && !blocked.check(address, 'ipv6');
}

export function publicUrl(value: string): URL {
    let url: URL;
    try {
        url = new URL(value);
    } catch {
        throw new AppError('Enter a valid HTTP or HTTPS URL.', 400);
    }
    const host = url.hostname.replace(/^\[|\]$/g, '');
    if (
        !['http:', 'https:'].includes(url.protocol) ||
        url.username ||
        url.password ||
        (url.port && !['80', '443'].includes(url.port)) ||
        (isIP(host) && !isPublicAddress(host))
    ) {
        throw new AppError('Only public HTTP and HTTPS webpages are supported.', 400);
    }
    return url;
}

// Validate at connection time so DNS changes and redirects cannot reach private services.
const safeLookup: NonNullable<ConstructorParameters<typeof HttpAgent>[0]>['lookup'] = (hostname, options, callback) => {
    lookup(hostname, { all: true }, (error, addresses) => {
        if (error) return callback(error, '', 4);
        if (!addresses.length || addresses.some((item) => !isPublicAddress(item.address))) {
            return callback(new Error('This address is not a public webpage.'), '', 4);
        }
        if (options.all) return callback(null, addresses);
        callback(null, addresses[0].address, addresses[0].family);
    });
};
export const publicHttpAgent = new HttpAgent({ lookup: safeLookup });
export const publicHttpsAgent = new HttpsAgent({ lookup: safeLookup });
