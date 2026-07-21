import { NextResponse } from 'next/server'

function retiredRoute() {
  return NextResponse.json({ error: 'Not found' }, { status: 404 })
}

export function GET() { return retiredRoute() }
export function POST() { return retiredRoute() }
