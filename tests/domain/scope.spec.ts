import { describe, it, expect } from 'vitest'
import { targetsInCommand, targetInScope, firstOutOfScope, ipv4InCidr } from '../../src/domain/scope'

describe('target extraction from a command line', () => {
  it('reads a bare address, a URL host and an ssh destination', () => {
    expect(targetsInCommand('nmap -sT -p 22,80 10.0.0.5')).toEqual(['10.0.0.5'])
    expect(targetsInCommand('curl -s http://192.0.2.10:8080/login.php')).toEqual(['192.0.2.10'])
    expect(targetsInCommand('ssh -o BatchMode=yes user@192.0.2.10 uname -a')).toContain('192.0.2.10')
  })

  it('keeps the CIDR suffix when one is written, and de-duplicates repeats', () => {
    expect(targetsInCommand('nmap 10.0.0.0/24 --exclude 10.0.0.1')).toEqual(['10.0.0.0/24', '10.0.0.1'])
    expect(targetsInCommand('curl http://10.0.0.5 && curl http://10.0.0.5/x')).toEqual(['10.0.0.5'])
  })

  it('extracts hosts from non-HTTP schemes and stops at shell control operators', () => {
    expect(targetsInCommand('curl -s gopher://127.0.0.1:6379/_INFO')).toEqual(['127.0.0.1'])
    expect(targetsInCommand('curl ftp://files.example.com/archive.bin')).toEqual(['files.example.com'])
    expect(targetsInCommand('curl http://evil.test|id')).toEqual(['evil.test'])
    expect(targetsInCommand('curl http://evil.test;id')).toEqual(['evil.test'])
    expect(targetsInCommand('curl http://evil.test&&id')).toEqual(['evil.test'])
    expect(targetsInCommand('curl "http://allowed.test/path?x=1&y=2"')).toEqual(['allowed.test'])
  })

  it('returns nothing for a purely local command, so scope is not invented', () => {
    expect(targetsInCommand('whoami')).toEqual([])
    expect(targetsInCommand('echo prism-exec-ok')).toEqual([])
    expect(targetsInCommand('')).toEqual([])
  })

  it('rejects impossible octets instead of treating them as hosts', () => {
    expect(targetsInCommand('nmap 999.1.1.1')).toEqual([])
  })
})

describe('mandate scope matching', () => {
  it('matches exact hosts and addresses', () => {
    expect(targetInScope('10.0.0.5', ['10.0.0.5'])).toBe(true)
    expect(targetInScope('10.0.0.6', ['10.0.0.5'])).toBe(false)
  })

  it('matches an address inside a CIDR', () => {
    expect(ipv4InCidr('10.0.0.5', '10.0.0.0/24')).toBe(true)
    expect(ipv4InCidr('10.0.1.5', '10.0.0.0/24')).toBe(false)
    expect(targetInScope('10.0.0.5', ['10.0.0.0/24'])).toBe(true)
  })

  it('matches a wildcard domain but not the bare suffix', () => {
    expect(targetInScope('api.example.com', ['*.example.com'])).toBe(true)
    expect(targetInScope('example.com', ['*.example.com'])).toBe(false)
  })

  it('matches URL-form mandate targets by hostname, as extracted from commands', () => {
    expect(targetInScope('api.example.com', ['https://api.example.com/'])).toBe(true)
    expect(targetInScope('API.EXAMPLE.COM', ['https://api.example.com:8443/path'])).toBe(true)
    expect(targetInScope('https://api.example.com/login', ['api.example.com'])).toBe(true)
    expect(targetInScope('evil.example.com', ['https://api.example.com/'])).toBe(false)
    expect(targetInScope('api.example.com.evil.test', ['https://api.example.com/'])).toBe(false)
    // URL parsing ignores userinfo when selecting the host, so a command aimed at evil.test cannot borrow api.example.com's authority.
    expect(targetInScope('https://api.example.com@evil.test/', ['api.example.com'])).toBe(false)
    expect(targetInScope('evil.test', ['https://api.example.com@evil.test/'])).toBe(true)
    expect(firstOutOfScope(['api.example.com'], ['https://api.example.com/'])).toBeNull()
    expect(targetInScope('files.example.com', ['ftp://files.example.com/pub/'])).toBe(true)
  })

  it('treats loopback as local, never as a remote target', () => {
    expect(targetInScope('127.0.0.1', ['10.0.0.5'])).toBe(true)
    expect(targetInScope('localhost', [])).toBe(true)
  })

  it('reports the first endpoint outside the list', () => {
    expect(firstOutOfScope(['10.0.0.5', '10.0.0.9'], ['10.0.0.5'])).toBe('10.0.0.9')
    expect(firstOutOfScope(['10.0.0.5'], ['10.0.0.5'])).toBeNull()
  })
})
