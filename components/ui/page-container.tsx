import { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface PageContainerProps {
  children: ReactNode
  className?: string
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | 'full'
}

export function PageContainer({ 
  children, 
  className,
  maxWidth = 'xl' 
}: PageContainerProps) {
  const maxWidthClasses = {
    sm: 'max-w-2xl',
    md: 'max-w-3xl',
    lg: 'max-w-4xl',
    xl: 'max-w-6xl',
    full: 'max-w-full'
  }
  
  return (
    <div className={cn("flex-1 overflow-auto", className)}>
      <div className={cn("mx-auto px-6 py-8", maxWidthClasses[maxWidth])}>
        {children}
      </div>
    </div>
  )
}

interface PageHeaderProps {
  title: string
  subtitle?: string
  action?: ReactNode
  className?: string
}

export function PageHeader({ title, subtitle, action, className }: PageHeaderProps) {
  return (
    <div className={cn("mb-8 flex items-center justify-between", className)}>
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-2 text-lg text-slate-600">
            {subtitle}
          </p>
        )}
      </div>
      {action}
    </div>
  )
}

interface PageSectionProps {
  children: ReactNode
  className?: string
}

export function PageSection({ children, className }: PageSectionProps) {
  return (
    <section className={cn("mb-8", className)}>
      {children}
    </section>
  )
}

interface CardContainerProps {
  children: ReactNode
  className?: string
}

export function CardContainer({ children, className }: CardContainerProps) {
  return (
    <div className={cn("bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden", className)}>
      {children}
    </div>
  )
}