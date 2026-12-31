import { BlockList, isIP } from 'node:net';

const v4 = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10], // carrier-grade NAT; also Alibaba Cloud metadata
  ['127.0.0.0', 8],
  ['168.63.129.16', 32], // Azure platform endpoint, a public address that is only reachable inside
  ['169.254.0.0', 16], // link-local, including cloud metadata
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const)
  v4.addSubnet(net, bits, 'ipv4');

// Only 2000::/3 is globally routed, so everything else (loopback, unique-local, link-local, multicast,
// IPv4-mapped, NAT64) is refused by default. These are the exceptions inside it.
const v6Global = new BlockList();
v6Global.addSubnet('2000::', 3, 'ipv6');
const v6Special = new BlockList();
for (const [net, bits] of [
  ['2001::', 23], // protocol assignments, including Teredo, which embeds IPv4
  ['2001:db8::', 32],
  ['2002::', 16], // 6to4 embeds IPv4
  ['3fff::', 20],
] as const)
  v6Special.addSubnet(net, bits, 'ipv6');

/** True only for addresses on the public internet. */
export function isPublicAddress(address: string): boolean {
  switch (isIP(address)) {
    case 4:
      return !v4.check(address, 'ipv4');
    case 6:
      return v6Global.check(address, 'ipv6') && !v6Special.check(address, 'ipv6');
    default:
      return false;
  }
}

const LOCAL_NAME =
  /(?:^|\.)(?:localhost|local|internal|intranet|lan|home|corp|localdomain|home\.arpa)$/;

/** Names that never belong to the public internet, refused before any DNS query. */
export const isLocalName = (host: string) => !host.includes('.') || LOCAL_NAME.test(host);
