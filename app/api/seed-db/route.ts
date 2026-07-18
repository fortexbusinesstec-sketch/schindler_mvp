import { NextResponse } from 'next/server';
import { initializeDatabase } from '@/lib/init-db';
import { seedDatabase } from '@/lib/seed-db';

export async function GET() {
  try {
    // First initialize the database schema
    await initializeDatabase();
    
    // Then seed with test data
    await seedDatabase();
    
    return NextResponse.json({ 
      success: true, 
      message: 'Database initialized and seeded successfully' 
    });
  } catch (error) {
    console.error('Error initializing and seeding database:', error);
    return NextResponse.json(
      { 
        success: false, 
        message: 'Error initializing and seeding database',
        error: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
