'use client'

import React, { useState, useCallback, useEffect } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from '@/components/ui/table'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { HiOutlineMailOpen, HiOutlineMail, HiOutlineCalendar, HiOutlineUsers, HiOutlinePlusCircle, HiOutlineRefresh, HiOutlineCheck, HiOutlineX, HiOutlineClock, HiOutlineChevronDown, HiOutlineChevronUp, HiOutlineEye, HiOutlineSearch, HiOutlineTrendingUp, HiOutlineChartBar, HiOutlineLightningBolt, HiOutlineArrowLeft } from 'react-icons/hi'

// ─── Constants ───────────────────────────────────────────────────────────────

const AGENT_IDS = {
  OUTREACH_COORDINATOR: '69996c65e3502b03b1c6e11a',
  EMAIL_DRAFTING: '69996c3b9f3636d6dd809834',
  FOLLOWUP_SCHEDULER: '69996c53059cef658bf46cfe',
  EMAIL_SENDER: '69996c812361782dde9da416',
  RESPONSE_TRACKER: '69996c82059cef658bf46d07',
} as const

const AGENTS_INFO = [
  { id: AGENT_IDS.OUTREACH_COORDINATOR, name: 'Outreach Coordinator', purpose: 'Coordinates email drafting + calendar scheduling', type: 'Manager' },
  { id: AGENT_IDS.EMAIL_DRAFTING, name: 'Email Drafting Agent', purpose: 'Drafts personalized emails', type: 'Sub-agent' },
  { id: AGENT_IDS.FOLLOWUP_SCHEDULER, name: 'Follow-Up Scheduler', purpose: 'Creates calendar events', type: 'Sub-agent' },
  { id: AGENT_IDS.EMAIL_SENDER, name: 'Email Sender Agent', purpose: 'Sends approved emails via Gmail', type: 'Independent' },
  { id: AGENT_IDS.RESPONSE_TRACKER, name: 'Response Tracker', purpose: 'Fetches/classifies investor responses', type: 'Independent' },
]

const STORAGE_KEY = 'fundpilot_investors'

// ─── Types ───────────────────────────────────────────────────────────────────

interface Investor {
  id: string
  investorName: string
  fundName: string
  investorEmail: string
  thesis: string
  portfolio: string
  startupName: string
  metrics: string
  fundingAsk: string
  followUpTimeframe: string
  status: 'awaiting' | 'interested' | 'follow_up_needed' | 'declined' | 'closed'
  dateSent: string
  lastActivity: string
  subjectLine?: string
  emailBody?: string
  investorContext?: string
  personalizationPoints?: string[]
  calendarEventTitle?: string
  calendarEventDate?: string
  calendarEventDescription?: string
  calendarConfirmation?: string
  responseSummary?: string
  recommendedAction?: string
}

interface OutreachFormData {
  investorName: string
  fundName: string
  investorEmail: string
  thesis: string
  portfolio: string
  startupName: string
  metrics: string
  fundingAsk: string
  followUpTimeframe: string
}

interface OutreachDraft {
  subjectLine: string
  emailBody: string
  investorContext: string
  personalizationPoints: string[]
  calendarEventTitle: string
  calendarEventDate: string
  calendarEventDescription: string
  calendarConfirmation: string
}

interface Notification {
  id: string
  type: 'success' | 'error' | 'info'
  message: string
}

type ViewType = 'dashboard' | 'pipeline'

// ─── Utilities ───────────────────────────────────────────────────────────────

function parseAgentResponse(result: any): any {
  let data = result?.response?.result
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data)
    } catch {
      const jsonMatch = data.match(/```(?:json)?\s*([\s\S]*?)```/)
      if (jsonMatch) {
        try {
          data = JSON.parse(jsonMatch[1].trim())
        } catch {
          return { text: data }
        }
      } else {
        return { text: data }
      }
    }
  }
  if (!data || typeof data !== 'object') {
    const msg = result?.response?.message
    if (typeof msg === 'string') {
      try {
        data = JSON.parse(msg)
      } catch {
        return { text: msg || 'No response' }
      }
    }
  }
  return data || {}
}

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9)
}

function formatDate(dateStr: string): string {
  if (!dateStr) return '-'
  try {
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return dateStr
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  } catch {
    return dateStr
  }
}

function getStatusColor(status: string): string {
  switch (status) {
    case 'interested':
      return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
    case 'awaiting':
      return 'bg-amber-500/20 text-amber-400 border-amber-500/30'
    case 'follow_up_needed':
      return 'bg-orange-500/20 text-orange-400 border-orange-500/30'
    case 'declined':
    case 'closed':
      return 'bg-red-500/20 text-red-400 border-red-500/30'
    case 'no_response':
      return 'bg-slate-500/20 text-slate-400 border-slate-500/30'
    default:
      return 'bg-slate-500/20 text-slate-400 border-slate-500/30'
  }
}

function getStatusLabel(status: string): string {
  switch (status) {
    case 'interested': return 'Interested'
    case 'awaiting': return 'Awaiting'
    case 'follow_up_needed': return 'Follow-Up Needed'
    case 'declined': return 'Declined'
    case 'closed': return 'Closed'
    case 'no_response': return 'No Response'
    default: return status
  }
}

// ─── Markdown Renderer ──────────────────────────────────────────────────────

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">{part}</strong>
    ) : (
      part
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## '))
          return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# '))
          return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* '))
          return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line))
          return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

// ─── Sample Data ─────────────────────────────────────────────────────────────

const SAMPLE_INVESTORS: Investor[] = [
  {
    id: 'sample1',
    investorName: 'Sarah Chen',
    fundName: 'Horizon Ventures',
    investorEmail: 'sarah.chen@horizonvc.com',
    thesis: 'EdTech, Future of Work, AI-powered learning',
    portfolio: 'LearnCo, SkillPath, EduAI',
    startupName: 'StudyPilot AI',
    metrics: '3x user growth, 15K MAU, $50K MRR',
    fundingAsk: 'Pre-seed',
    followUpTimeframe: '5 days',
    status: 'interested',
    dateSent: '2026-02-15',
    lastActivity: '2026-02-18',
    subjectLine: 'Re: Your EdTech Thesis + Our 3x Growth',
    emailBody: 'Dear Sarah, I noticed your recent investment in LearnCo and your focus on EdTech platforms. Our AI-powered study companion has seen 3x user growth in the past quarter...',
    investorContext: 'Partner at Horizon Ventures, focused on EdTech and future of work. Recent investments include LearnCo (Series A, 2024) and SkillPath (Seed, 2023).',
    personalizationPoints: ['Portfolio company LearnCo operates in adjacent EdTech space', 'Fund thesis aligns with AI-powered learning', 'Recent blog post about student entrepreneurship'],
    calendarEventTitle: 'Follow-up: Sarah Chen @ Horizon',
    calendarEventDate: '2026-02-20',
    calendarEventDescription: 'Follow-up with Sarah Chen. Thesis: EdTech. Key points: 3x growth.',
    calendarConfirmation: 'Calendar event created for February 20, 2026.',
    responseSummary: 'Replied expressing interest, asked for a deck and 30-min call.',
    recommendedAction: 'Send pitch deck and propose 3 meeting times for next week.',
  },
  {
    id: 'sample2',
    investorName: 'John Park',
    fundName: 'Park Ventures',
    investorEmail: 'john@parkventures.com',
    thesis: 'B2B SaaS, Developer Tools, Infrastructure',
    portfolio: 'DevStack, CloudBuild',
    startupName: 'StudyPilot AI',
    metrics: '3x user growth, 15K MAU, $50K MRR',
    fundingAsk: 'Seed',
    followUpTimeframe: '1 week',
    status: 'awaiting',
    dateSent: '2026-02-17',
    lastActivity: '2026-02-17',
    subjectLine: 'AI Learning Platform - Seed Opportunity',
    emailBody: 'Hi John, Your portfolio in developer tools caught my attention...',
    calendarEventTitle: 'Follow-up: John Park @ Park Ventures',
    calendarEventDate: '2026-02-24',
  },
  {
    id: 'sample3',
    investorName: 'Maria Rodriguez',
    fundName: 'Catalyst Fund',
    investorEmail: 'maria@catalystfund.com',
    thesis: 'Consumer, Marketplace, Social Impact',
    portfolio: 'ImpactEd, GreenLearn',
    startupName: 'StudyPilot AI',
    metrics: '3x user growth, 15K MAU, $50K MRR',
    fundingAsk: 'Pre-seed',
    followUpTimeframe: '3 days',
    status: 'follow_up_needed',
    dateSent: '2026-02-10',
    lastActivity: '2026-02-14',
    subjectLine: 'Social Impact x AI Education',
    emailBody: 'Dear Maria, Your focus on social impact investing resonated deeply with our mission...',
    responseSummary: 'Opened email twice, no reply yet.',
    recommendedAction: 'Send follow-up with updated metrics and impact data.',
  },
  {
    id: 'sample4',
    investorName: 'Alex Thompson',
    fundName: 'Apex Capital',
    investorEmail: 'alex@apexcapital.com',
    thesis: 'FinTech, Blockchain, DeFi',
    portfolio: 'ChainPay, DeFi Labs',
    startupName: 'StudyPilot AI',
    metrics: '3x user growth, 15K MAU, $50K MRR',
    fundingAsk: 'Seed',
    followUpTimeframe: '1 week',
    status: 'declined',
    dateSent: '2026-02-05',
    lastActivity: '2026-02-08',
    subjectLine: 'AI Education - Seed Round',
    emailBody: 'Hi Alex, While your focus is FinTech, our AI infrastructure may interest you...',
    responseSummary: 'Replied: Not investing in EdTech at this time.',
    recommendedAction: 'No further contact. Archive.',
  },
  {
    id: 'sample5',
    investorName: 'Priya Sharma',
    fundName: 'Sequoia Scout',
    investorEmail: 'priya@sequoia.com',
    thesis: 'AI/ML, Deep Tech, Enterprise',
    portfolio: 'NeuralSoft, DataFlow',
    startupName: 'StudyPilot AI',
    metrics: '3x user growth, 15K MAU, $50K MRR',
    fundingAsk: 'Pre-seed',
    followUpTimeframe: '5 days',
    status: 'awaiting',
    dateSent: '2026-02-19',
    lastActivity: '2026-02-19',
    subjectLine: 'AI-First Learning: Pre-seed Opportunity',
    emailBody: 'Dear Priya, Your deep tech thesis and investments in NeuralSoft inspired this outreach...',
    investorContext: 'Scout partner at Sequoia, focuses on AI/ML infrastructure and applications.',
    personalizationPoints: ['AI-first approach aligns with her investment thesis', 'NeuralSoft portfolio synergy'],
    calendarEventTitle: 'Follow-up: Priya Sharma @ Sequoia',
    calendarEventDate: '2026-02-24',
  },
]

// ─── Error Boundary ──────────────────────────────────────────────────────────

class PageErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ─── Inline Sub-Components ──────────────────────────────────────────────────

function NotificationBanner({ notifications, onDismiss }: { notifications: Notification[]; onDismiss: (id: string) => void }) {
  if (notifications.length === 0) return null
  return (
    <div className="space-y-2 mb-4">
      {notifications.map((n) => (
        <div
          key={n.id}
          className={`flex items-center justify-between px-4 py-3 rounded-lg text-sm border ${n.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : n.type === 'error' ? 'bg-red-500/10 border-red-500/30 text-red-400' : 'bg-blue-500/10 border-blue-500/30 text-blue-400'}`}
        >
          <div className="flex items-center gap-2">
            {n.type === 'success' && <HiOutlineCheck className="h-4 w-4 flex-shrink-0" />}
            {n.type === 'error' && <HiOutlineX className="h-4 w-4 flex-shrink-0" />}
            {n.type === 'info' && <HiOutlineEye className="h-4 w-4 flex-shrink-0" />}
            <span>{n.message}</span>
          </div>
          <button onClick={() => onDismiss(n.id)} className="ml-2 hover:opacity-80 flex-shrink-0">
            <HiOutlineX className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  )
}

function StatCard({ icon, label, value, accent }: { icon: React.ReactNode; label: string; value: number; accent?: boolean }) {
  return (
    <Card className={accent ? 'border-emerald-500/30 bg-emerald-500/5' : ''}>
      <CardContent className="p-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">{label}</p>
            <p className="text-2xl font-bold">{value}</p>
          </div>
          <div className={`p-3 rounded-xl ${accent ? 'bg-emerald-500/20 text-emerald-400' : 'bg-secondary text-muted-foreground'}`}>
            {icon}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function LoadingOverlay({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 gap-4">
      <div className="relative">
        <div className="w-12 h-12 rounded-full border-2 border-emerald-500/20 border-t-emerald-500 animate-spin" />
      </div>
      <p className="text-sm text-muted-foreground animate-pulse">{message}</p>
      <div className="w-64 space-y-2 mt-4">
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
      </div>
    </div>
  )
}

function AgentStatusPanel({ activeAgentId }: { activeAgentId: string | null }) {
  return (
    <Card className="mt-4">
      <CardHeader className="pb-2 pt-3 px-3">
        <CardTitle className="text-xs font-medium flex items-center gap-1.5 text-muted-foreground">
          <HiOutlineLightningBolt className="h-3.5 w-3.5 text-emerald-400" />
          Agent Network
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0 px-3 pb-3">
        <div className="space-y-0.5">
          {AGENTS_INFO.map((agent) => (
            <div key={agent.id} className="flex items-center justify-between py-1.5 px-2 rounded-md text-xs hover:bg-secondary/50 transition-colors">
              <div className="flex items-center gap-2 min-w-0">
                <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${activeAgentId === agent.id ? 'bg-emerald-400 animate-pulse' : 'bg-muted-foreground/40'}`} />
                <span className="truncate text-[11px]">{agent.name}</span>
              </div>
              <span className="text-[9px] text-muted-foreground/60 ml-1 flex-shrink-0">{agent.type}</span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

// ─── Dashboard View ──────────────────────────────────────────────────────────

function DashboardView({
  stats,
  investors,
  onNewOutreach,
  onCheckResponses,
  checkingResponses,
  onViewPipeline,
}: {
  stats: { total: number; awaiting: number; interested: number; closed: number }
  investors: Investor[]
  onNewOutreach: () => void
  onCheckResponses: () => void
  checkingResponses: boolean
  onViewPipeline: () => void
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Dashboard</h2>
          <p className="text-sm text-muted-foreground mt-1">Overview of your investor outreach pipeline</p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" onClick={onCheckResponses} disabled={checkingResponses} className="gap-2">
            <HiOutlineRefresh className={`h-4 w-4 ${checkingResponses ? 'animate-spin' : ''}`} />
            {checkingResponses ? 'Checking...' : 'Check Responses'}
          </Button>
          <Button onClick={onNewOutreach} className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white border-0">
            <HiOutlinePlusCircle className="h-4 w-4" />
            New Outreach
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={<HiOutlineUsers className="h-5 w-5" />} label="Total Outreached" value={stats.total} />
        <StatCard icon={<HiOutlineClock className="h-5 w-5" />} label="Awaiting Response" value={stats.awaiting} />
        <StatCard icon={<HiOutlineMailOpen className="h-5 w-5" />} label="Interested" value={stats.interested} accent />
        <StatCard icon={<HiOutlineX className="h-5 w-5" />} label="Closed / Declined" value={stats.closed} />
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">Recent Outreach</CardTitle>
            {investors.length > 0 && (
              <Button variant="ghost" size="sm" onClick={onViewPipeline} className="gap-1 text-xs text-muted-foreground hover:text-foreground">
                View All
                <HiOutlineTrendingUp className="h-3 w-3" />
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          {investors.length === 0 ? (
            <div className="text-center py-12">
              <div className="w-16 h-16 mx-auto rounded-full bg-secondary flex items-center justify-center mb-4">
                <HiOutlineMail className="h-8 w-8 text-muted-foreground" />
              </div>
              <h3 className="text-base font-medium mb-2">No outreach yet</h3>
              <p className="text-sm text-muted-foreground mb-4 max-w-sm mx-auto">
                Start by creating your first personalized investor outreach. Our AI agents will research the investor and craft a tailored pitch.
              </p>
              <Button onClick={onNewOutreach} className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white border-0">
                <HiOutlinePlusCircle className="h-4 w-4" />
                Create First Outreach
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="text-xs text-muted-foreground">Investor</TableHead>
                    <TableHead className="text-xs text-muted-foreground">Fund</TableHead>
                    <TableHead className="text-xs text-muted-foreground">Status</TableHead>
                    <TableHead className="text-xs text-muted-foreground">Date Sent</TableHead>
                    <TableHead className="text-xs text-muted-foreground">Last Activity</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {investors.slice(0, 5).map(inv => (
                    <TableRow key={inv.id} className="border-border hover:bg-secondary/30 cursor-pointer" onClick={onViewPipeline}>
                      <TableCell className="font-medium text-sm">{inv.investorName}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{inv.fundName || '-'}</TableCell>
                      <TableCell>
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${getStatusColor(inv.status)}`}>
                          {getStatusLabel(inv.status)}
                        </span>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">{formatDate(inv.dateSent)}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{formatDate(inv.lastActivity)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

// ─── Pipeline View ──────────────────────────────────────────────────────────

function PipelineView({
  investors,
  allInvestors,
  filter,
  onFilterChange,
  expandedRow,
  onToggleRow,
  onCheckResponses,
  checkingResponses,
  onNewOutreach,
}: {
  investors: Investor[]
  allInvestors: Investor[]
  filter: string
  onFilterChange: (f: string) => void
  expandedRow: string | null
  onToggleRow: (id: string | null) => void
  onCheckResponses: () => void
  checkingResponses: boolean
  onNewOutreach: () => void
}) {
  const filterTabs = [
    { key: 'all', label: 'All', count: allInvestors.length },
    { key: 'awaiting', label: 'Awaiting', count: allInvestors.filter(i => i.status === 'awaiting').length },
    { key: 'interested', label: 'Interested', count: allInvestors.filter(i => i.status === 'interested').length },
    { key: 'follow_up_needed', label: 'Follow-Up', count: allInvestors.filter(i => i.status === 'follow_up_needed').length },
    { key: 'closed', label: 'Closed', count: allInvestors.filter(i => i.status === 'declined' || i.status === 'closed').length },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Pipeline</h2>
          <p className="text-sm text-muted-foreground mt-1">Track and manage all your investor outreach</p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" onClick={onCheckResponses} disabled={checkingResponses} className="gap-2">
            <HiOutlineRefresh className={`h-4 w-4 ${checkingResponses ? 'animate-spin' : ''}`} />
            {checkingResponses ? 'Checking...' : 'Check Responses'}
          </Button>
          <Button onClick={onNewOutreach} className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white border-0">
            <HiOutlinePlusCircle className="h-4 w-4" />
            New Outreach
          </Button>
        </div>
      </div>

      <div className="flex gap-2 flex-wrap">
        {filterTabs.map(tab => (
          <button
            key={tab.key}
            onClick={() => onFilterChange(tab.key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${filter === tab.key ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' : 'bg-secondary text-muted-foreground hover:text-foreground border border-transparent'}`}
          >
            {tab.label}
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${filter === tab.key ? 'bg-emerald-500/20' : 'bg-muted'}`}>{tab.count}</span>
          </button>
        ))}
      </div>

      <Card>
        <CardContent className="p-0">
          {investors.length === 0 ? (
            <div className="text-center py-12">
              <div className="w-16 h-16 mx-auto rounded-full bg-secondary flex items-center justify-center mb-4">
                <HiOutlineSearch className="h-8 w-8 text-muted-foreground" />
              </div>
              <h3 className="text-base font-medium mb-2">
                {filter === 'all' ? 'No investors in pipeline' : 'No matching investors'}
              </h3>
              <p className="text-sm text-muted-foreground mb-4">
                {filter === 'all' ? 'Start by creating your first outreach.' : 'Try a different filter or create a new outreach.'}
              </p>
              {filter === 'all' && (
                <Button onClick={onNewOutreach} className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white border-0">
                  <HiOutlinePlusCircle className="h-4 w-4" />
                  New Outreach
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="text-xs text-muted-foreground w-8" />
                    <TableHead className="text-xs text-muted-foreground">Investor</TableHead>
                    <TableHead className="text-xs text-muted-foreground">Fund</TableHead>
                    <TableHead className="text-xs text-muted-foreground">Email</TableHead>
                    <TableHead className="text-xs text-muted-foreground">Status</TableHead>
                    <TableHead className="text-xs text-muted-foreground">Date Sent</TableHead>
                    <TableHead className="text-xs text-muted-foreground">Follow-Up</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {investors.map(inv => (
                    <React.Fragment key={inv.id}>
                      <TableRow
                        className="border-border hover:bg-secondary/30 cursor-pointer transition-colors"
                        onClick={() => onToggleRow(expandedRow === inv.id ? null : inv.id)}
                      >
                        <TableCell className="w-8 px-3">
                          {expandedRow === inv.id
                            ? <HiOutlineChevronUp className="h-4 w-4 text-muted-foreground" />
                            : <HiOutlineChevronDown className="h-4 w-4 text-muted-foreground" />
                          }
                        </TableCell>
                        <TableCell className="font-medium text-sm">{inv.investorName}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{inv.fundName || '-'}</TableCell>
                        <TableCell className="text-xs text-muted-foreground font-mono">{inv.investorEmail}</TableCell>
                        <TableCell>
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${getStatusColor(inv.status)}`}>
                            {getStatusLabel(inv.status)}
                          </span>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">{formatDate(inv.dateSent)}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{formatDate(inv.calendarEventDate ?? '')}</TableCell>
                      </TableRow>

                      {expandedRow === inv.id && (
                        <TableRow className="border-border bg-secondary/10 hover:bg-secondary/10">
                          <TableCell colSpan={7} className="p-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div className="space-y-3">
                                <div>
                                  <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Subject</p>
                                  <p className="text-sm">{inv.subjectLine ?? '-'}</p>
                                </div>
                                <div>
                                  <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Email Preview</p>
                                  <p className="text-sm text-muted-foreground">{inv.emailBody ? (inv.emailBody.length > 200 ? inv.emailBody.slice(0, 200) + '...' : inv.emailBody) : '-'}</p>
                                </div>
                                {inv.investorContext && (
                                  <div>
                                    <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Investor Context</p>
                                    <p className="text-sm text-muted-foreground">{inv.investorContext}</p>
                                  </div>
                                )}
                                {Array.isArray(inv.personalizationPoints) && inv.personalizationPoints.length > 0 && (
                                  <div>
                                    <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Personalization</p>
                                    <ul className="space-y-1">
                                      {inv.personalizationPoints.map((p, i) => (
                                        <li key={i} className="text-xs text-muted-foreground flex items-start gap-1.5">
                                          <HiOutlineCheck className="h-3 w-3 text-emerald-400 mt-0.5 flex-shrink-0" />
                                          {p}
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                              </div>
                              <div className="space-y-3">
                                {inv.calendarEventTitle && (
                                  <div>
                                    <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Calendar Event</p>
                                    <div className="flex items-start gap-2">
                                      <HiOutlineCalendar className="h-4 w-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                                      <div>
                                        <p className="text-sm">{inv.calendarEventTitle}</p>
                                        <p className="text-xs text-muted-foreground">{formatDate(inv.calendarEventDate ?? '')}</p>
                                      </div>
                                    </div>
                                  </div>
                                )}
                                {inv.responseSummary && (
                                  <div>
                                    <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Response Summary</p>
                                    <p className="text-sm">{inv.responseSummary}</p>
                                  </div>
                                )}
                                {inv.recommendedAction && (
                                  <div>
                                    <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Recommended Action</p>
                                    <div className="px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                                      <p className="text-xs text-emerald-400">{inv.recommendedAction}</p>
                                    </div>
                                  </div>
                                )}
                                <div className="grid grid-cols-2 gap-3">
                                  <div>
                                    <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Funding Ask</p>
                                    <Badge variant="secondary" className="text-xs">{inv.fundingAsk}</Badge>
                                  </div>
                                  <div>
                                    <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Timeframe</p>
                                    <Badge variant="secondary" className="text-xs">{inv.followUpTimeframe}</Badge>
                                  </div>
                                </div>
                                <div>
                                  <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Thesis</p>
                                  <p className="text-xs text-muted-foreground">{inv.thesis || '-'}</p>
                                </div>
                              </div>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </React.Fragment>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

// ─── Outreach Form ──────────────────────────────────────────────────────────

function OutreachForm({
  formData,
  onChange,
  onSubmit,
  loading,
}: {
  formData: OutreachFormData
  onChange: (data: OutreachFormData) => void
  onSubmit: () => void
  loading: boolean
}) {
  const updateField = (field: keyof OutreachFormData, value: string) => {
    onChange({ ...formData, [field]: value })
  }

  const isValid = formData.investorName.trim() !== '' && formData.investorEmail.trim() !== '' && formData.startupName.trim() !== ''

  return (
    <div className="space-y-6 pt-2">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-4">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <HiOutlineUsers className="h-4 w-4" /> Investor Details
          </h3>
          <div>
            <Label htmlFor="investorName" className="text-xs">Investor Name *</Label>
            <Input id="investorName" placeholder="e.g. Sarah Chen" value={formData.investorName} onChange={(e) => updateField('investorName', e.target.value)} className="mt-1" />
          </div>
          <div>
            <Label htmlFor="fundName" className="text-xs">Fund Name</Label>
            <Input id="fundName" placeholder="e.g. Horizon Ventures" value={formData.fundName} onChange={(e) => updateField('fundName', e.target.value)} className="mt-1" />
          </div>
          <div>
            <Label htmlFor="investorEmail" className="text-xs">Email *</Label>
            <Input id="investorEmail" type="email" placeholder="e.g. sarah@horizonvc.com" value={formData.investorEmail} onChange={(e) => updateField('investorEmail', e.target.value)} className="mt-1" />
          </div>
          <div>
            <Label htmlFor="thesis" className="text-xs">Thesis / Focus Areas</Label>
            <Textarea id="thesis" placeholder="e.g. EdTech, AI, Future of Work" value={formData.thesis} onChange={(e) => updateField('thesis', e.target.value)} rows={2} className="mt-1" />
          </div>
          <div>
            <Label htmlFor="portfolio" className="text-xs">Portfolio Companies</Label>
            <Textarea id="portfolio" placeholder="e.g. LearnCo, SkillPath, EduAI" value={formData.portfolio} onChange={(e) => updateField('portfolio', e.target.value)} rows={2} className="mt-1" />
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <HiOutlineLightningBolt className="h-4 w-4" /> Startup Details
          </h3>
          <div>
            <Label htmlFor="startupName" className="text-xs">Startup Name *</Label>
            <Input id="startupName" placeholder="e.g. StudyPilot AI" value={formData.startupName} onChange={(e) => updateField('startupName', e.target.value)} className="mt-1" />
          </div>
          <div>
            <Label htmlFor="metrics" className="text-xs">Key Metrics / Traction</Label>
            <Textarea id="metrics" placeholder="e.g. 3x user growth, 15K MAU, $50K MRR" value={formData.metrics} onChange={(e) => updateField('metrics', e.target.value)} rows={3} className="mt-1" />
          </div>
          <div>
            <Label htmlFor="fundingAsk" className="text-xs">Funding Ask</Label>
            <Select value={formData.fundingAsk} onValueChange={(val) => updateField('fundingAsk', val)}>
              <SelectTrigger className="mt-1">
                <SelectValue placeholder="Select round" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Pre-seed">Pre-seed</SelectItem>
                <SelectItem value="Seed">Seed</SelectItem>
                <SelectItem value="Series A">Series A</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="followUpTimeframe" className="text-xs">Follow-up Timeframe</Label>
            <Select value={formData.followUpTimeframe} onValueChange={(val) => updateField('followUpTimeframe', val)}>
              <SelectTrigger className="mt-1">
                <SelectValue placeholder="Select timeframe" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="3 days">3 days</SelectItem>
                <SelectItem value="5 days">5 days</SelectItem>
                <SelectItem value="1 week">1 week</SelectItem>
                <SelectItem value="2 weeks">2 weeks</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <Separator />

      <div className="flex justify-end gap-3">
        <Button onClick={onSubmit} disabled={!isValid || loading} className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white border-0">
          {loading ? (
            <>
              <div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
              Generating...
            </>
          ) : (
            <>
              <HiOutlineLightningBolt className="h-4 w-4" />
              Generate Outreach
            </>
          )}
        </Button>
      </div>
    </div>
  )
}

// ─── Review Screen ──────────────────────────────────────────────────────────

function ReviewScreen({
  draft,
  editSubject,
  editBody,
  onSubjectChange,
  onBodyChange,
  onSend,
  onRegenerate,
  onCancel,
  sending,
  loading,
}: {
  draft: OutreachDraft
  editSubject: string
  editBody: string
  onSubjectChange: (v: string) => void
  onBodyChange: (v: string) => void
  onSend: () => void
  onRegenerate: () => void
  onCancel: () => void
  sending: boolean
  loading: boolean
}) {
  return (
    <div className="space-y-5 pt-2">
      <div className="space-y-3">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
          <HiOutlineMail className="h-4 w-4" /> Email Draft
        </h3>
        <div>
          <Label htmlFor="reviewSubject" className="text-xs">Subject Line</Label>
          <Input id="reviewSubject" value={editSubject} onChange={(e) => onSubjectChange(e.target.value)} className="mt-1" />
        </div>
        <div>
          <Label htmlFor="reviewBody" className="text-xs">Email Body</Label>
          <Textarea id="reviewBody" value={editBody} onChange={(e) => onBodyChange(e.target.value)} rows={10} className="mt-1 font-mono text-sm" />
        </div>
      </div>

      {(draft.investorContext || (Array.isArray(draft.personalizationPoints) && draft.personalizationPoints.length > 0)) && (
        <Card className="border-emerald-500/20 bg-emerald-500/5">
          <CardContent className="p-4 space-y-3">
            <h4 className="text-sm font-semibold flex items-center gap-2">
              <HiOutlineEye className="h-4 w-4 text-emerald-400" />
              Personalization Insights
            </h4>
            {draft.investorContext && (
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Investor Context</p>
                <p className="text-sm">{draft.investorContext}</p>
              </div>
            )}
            {Array.isArray(draft.personalizationPoints) && draft.personalizationPoints.length > 0 && (
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Key Points</p>
                <ul className="space-y-1.5">
                  {draft.personalizationPoints.map((point, i) => (
                    <li key={i} className="text-sm flex items-start gap-2">
                      <HiOutlineCheck className="h-3.5 w-3.5 text-emerald-400 mt-0.5 flex-shrink-0" />
                      {point}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {(draft.calendarEventTitle || draft.calendarConfirmation) && (
        <Card>
          <CardContent className="p-4 space-y-2">
            <h4 className="text-sm font-semibold flex items-center gap-2">
              <HiOutlineCalendar className="h-4 w-4 text-emerald-400" />
              Follow-Up Calendar Event
            </h4>
            {draft.calendarEventTitle && (
              <div className="flex items-center gap-2 text-sm">
                <span className="text-muted-foreground">Event:</span>
                <span>{draft.calendarEventTitle}</span>
              </div>
            )}
            {draft.calendarEventDate && (
              <div className="flex items-center gap-2 text-sm">
                <span className="text-muted-foreground">Date:</span>
                <Badge variant="secondary">{formatDate(draft.calendarEventDate)}</Badge>
              </div>
            )}
            {draft.calendarEventDescription && (
              <div>
                <span className="text-xs text-muted-foreground">Description:</span>
                <p className="text-sm mt-0.5 text-muted-foreground">{draft.calendarEventDescription}</p>
              </div>
            )}
            {draft.calendarConfirmation && (
              <div className="flex items-center gap-2 text-xs text-emerald-400 mt-1">
                <HiOutlineCheck className="h-3.5 w-3.5 flex-shrink-0" />
                {draft.calendarConfirmation}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Separator />

      <div className="flex flex-col sm:flex-row justify-end gap-3">
        <Button variant="ghost" onClick={onCancel} className="text-muted-foreground">Cancel</Button>
        <Button variant="outline" onClick={onRegenerate} disabled={loading} className="gap-2">
          <HiOutlineRefresh className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Regenerate
        </Button>
        <Button onClick={onSend} disabled={sending || !editSubject.trim() || !editBody.trim()} className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white border-0">
          {sending ? (
            <>
              <div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
              Sending...
            </>
          ) : (
            <>
              <HiOutlineCheck className="h-4 w-4" />
              Approve & Send
            </>
          )}
        </Button>
      </div>
    </div>
  )
}

// ─── Main Page Component ────────────────────────────────────────────────────

export default function Page() {
  const [currentView, setCurrentView] = useState<ViewType>('dashboard')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

  const [investors, setInvestors] = useState<Investor[]>([])
  const [sampleMode, setSampleMode] = useState(false)

  const [showOutreachModal, setShowOutreachModal] = useState(false)
  const [outreachForm, setOutreachForm] = useState<OutreachFormData>({
    investorName: '', fundName: '', investorEmail: '',
    thesis: '', portfolio: '', startupName: '',
    metrics: '', fundingAsk: 'Pre-seed', followUpTimeframe: '5 days',
  })
  const [outreachDraft, setOutreachDraft] = useState<OutreachDraft | null>(null)
  const [outreachStep, setOutreachStep] = useState<'form' | 'loading' | 'review'>('form')

  const [editSubject, setEditSubject] = useState('')
  const [editBody, setEditBody] = useState('')

  const [loading, setLoading] = useState(false)
  const [sendingEmail, setSendingEmail] = useState(false)
  const [checkingResponses, setCheckingResponses] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  const [notifications, setNotifications] = useState<Notification[]>([])

  const [pipelineFilter, setPipelineFilter] = useState('all')
  const [expandedRow, setExpandedRow] = useState<string | null>(null)

  // ─── Persistence ────────────────────────────────────────────────────────

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored) {
        const parsed = JSON.parse(stored)
        if (Array.isArray(parsed)) {
          setInvestors(parsed)
        }
      }
    } catch {
      // ignore parse errors
    }
  }, [])

  useEffect(() => {
    if (investors.length > 0) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(investors))
      } catch {
        // ignore storage errors
      }
    }
  }, [investors])

  // ─── Notification Helpers ───────────────────────────────────────────────

  const addNotification = useCallback((type: Notification['type'], message: string) => {
    const id = generateId()
    setNotifications(prev => [...prev, { id, type, message }])
    setTimeout(() => {
      setNotifications(prev => prev.filter(n => n.id !== id))
    }, 5000)
  }, [])

  const dismissNotification = useCallback((id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id))
  }, [])

  // ─── Display Data ──────────────────────────────────────────────────────

  const displayInvestors = sampleMode ? SAMPLE_INVESTORS : investors

  const stats = {
    total: displayInvestors.length,
    awaiting: displayInvestors.filter(i => i.status === 'awaiting').length,
    interested: displayInvestors.filter(i => i.status === 'interested').length,
    closed: displayInvestors.filter(i => i.status === 'declined' || i.status === 'closed').length,
  }

  const filteredInvestors = pipelineFilter === 'all'
    ? displayInvestors
    : displayInvestors.filter(i => {
        if (pipelineFilter === 'closed') return i.status === 'declined' || i.status === 'closed'
        return i.status === pipelineFilter
      })

  // ─── Outreach Generation ───────────────────────────────────────────────

  const handleGenerateOutreach = useCallback(async () => {
    const { investorName, fundName, investorEmail, thesis, portfolio, startupName, metrics, fundingAsk, followUpTimeframe } = outreachForm

    if (!investorName.trim() || !investorEmail.trim() || !startupName.trim()) {
      addNotification('error', 'Please fill in Investor Name, Email, and Startup Name.')
      return
    }

    setOutreachStep('loading')
    setLoading(true)
    setActiveAgentId(AGENT_IDS.OUTREACH_COORDINATOR)

    try {
      const message = `Generate a personalized investor outreach for:

INVESTOR DETAILS:
- Name: ${investorName}
- Fund: ${fundName}
- Email: ${investorEmail}
- Thesis/Focus Areas: ${thesis}
- Portfolio Companies: ${portfolio}

STARTUP DETAILS:
- Startup Name: ${startupName}
- Key Metrics/Traction: ${metrics}
- Funding Ask: ${fundingAsk}
- Follow-up Timeframe: ${followUpTimeframe}

Please research this investor, draft a personalized outreach email, and schedule a follow-up calendar event for ${followUpTimeframe} from today.`

      const result = await callAIAgent(message, AGENT_IDS.OUTREACH_COORDINATOR)
      const data = parseAgentResponse(result)

      if (result?.success && data && !data.text) {
        const draft: OutreachDraft = {
          subjectLine: data.subject_line ?? 'Outreach Email',
          emailBody: data.email_body ?? '',
          investorContext: data.investor_context ?? '',
          personalizationPoints: Array.isArray(data.personalization_points) ? data.personalization_points : [],
          calendarEventTitle: data.calendar_event_title ?? '',
          calendarEventDate: data.calendar_event_date ?? '',
          calendarEventDescription: data.calendar_event_description ?? '',
          calendarConfirmation: data.calendar_confirmation ?? '',
        }
        setOutreachDraft(draft)
        setEditSubject(draft.subjectLine)
        setEditBody(draft.emailBody)
        setOutreachStep('review')
        addNotification('success', 'Outreach draft generated successfully!')
      } else {
        const fallbackText = data?.text ?? result?.error ?? 'Failed to generate outreach.'
        addNotification('error', typeof fallbackText === 'string' ? fallbackText.slice(0, 200) : 'Failed to generate outreach.')
        setOutreachStep('form')
      }
    } catch {
      addNotification('error', 'An error occurred while generating outreach.')
      setOutreachStep('form')
    } finally {
      setLoading(false)
      setActiveAgentId(null)
    }
  }, [outreachForm, addNotification])

  // ─── Send Email ────────────────────────────────────────────────────────

  const handleSendEmail = useCallback(async () => {
    if (!outreachDraft) return

    setSendingEmail(true)
    setActiveAgentId(AGENT_IDS.EMAIL_SENDER)

    try {
      const message = `Send the following email:

TO: ${outreachForm.investorEmail}
SUBJECT: ${editSubject}
BODY:
${editBody}`

      const result = await callAIAgent(message, AGENT_IDS.EMAIL_SENDER)
      const data = parseAgentResponse(result)

      const newInvestor: Investor = {
        id: generateId(),
        investorName: outreachForm.investorName,
        fundName: outreachForm.fundName,
        investorEmail: outreachForm.investorEmail,
        thesis: outreachForm.thesis,
        portfolio: outreachForm.portfolio,
        startupName: outreachForm.startupName,
        metrics: outreachForm.metrics,
        fundingAsk: outreachForm.fundingAsk,
        followUpTimeframe: outreachForm.followUpTimeframe,
        status: 'awaiting',
        dateSent: new Date().toISOString().split('T')[0],
        lastActivity: new Date().toISOString().split('T')[0],
        subjectLine: editSubject,
        emailBody: editBody,
        investorContext: outreachDraft.investorContext,
        personalizationPoints: outreachDraft.personalizationPoints,
        calendarEventTitle: outreachDraft.calendarEventTitle,
        calendarEventDate: outreachDraft.calendarEventDate,
        calendarEventDescription: outreachDraft.calendarEventDescription,
        calendarConfirmation: outreachDraft.calendarConfirmation,
      }

      setInvestors(prev => [newInvestor, ...prev])

      const confirmMsg = data?.confirmation_message ?? data?.status ?? 'Email sent!'
      addNotification('success', typeof confirmMsg === 'string' ? confirmMsg : 'Email sent successfully!')

      setShowOutreachModal(false)
      setOutreachStep('form')
      setOutreachDraft(null)
      setOutreachForm({
        investorName: '', fundName: '', investorEmail: '',
        thesis: '', portfolio: '', startupName: '',
        metrics: '', fundingAsk: 'Pre-seed', followUpTimeframe: '5 days',
      })
      setEditSubject('')
      setEditBody('')
    } catch {
      addNotification('error', 'Failed to send email. Please try again.')
    } finally {
      setSendingEmail(false)
      setActiveAgentId(null)
    }
  }, [outreachDraft, outreachForm, editSubject, editBody, addNotification])

  // ─── Check Responses ──────────────────────────────────────────────────

  const handleCheckResponses = useCallback(async () => {
    const investorsToCheck = sampleMode ? SAMPLE_INVESTORS : investors
    if (investorsToCheck.length === 0) {
      addNotification('info', 'No investors to check. Create an outreach first.')
      return
    }

    setCheckingResponses(true)
    setActiveAgentId(AGENT_IDS.RESPONSE_TRACKER)

    try {
      const investorList = investorsToCheck.map(i => `- ${i.investorName} (${i.investorEmail})`).join('\n')
      const message = `Check for responses from the following investors:\n${investorList}\n\nFetch recent emails and classify each investor's response status.`

      const result = await callAIAgent(message, AGENT_IDS.RESPONSE_TRACKER)
      const data = parseAgentResponse(result)

      if (result?.success && data) {
        const updates = Array.isArray(data.pipeline_updates) ? data.pipeline_updates : []

        if (updates.length > 0 && !sampleMode) {
          setInvestors(prev => prev.map(inv => {
            const update = updates.find((u: any) =>
              (typeof u?.investor_email === 'string' && u.investor_email.toLowerCase() === inv.investorEmail.toLowerCase()) ||
              (typeof u?.investor_name === 'string' && u.investor_name.toLowerCase() === inv.investorName.toLowerCase())
            )
            if (update) {
              const statusMap: Record<string, Investor['status']> = {
                interested: 'interested',
                follow_up_needed: 'follow_up_needed',
                declined: 'declined',
                closed: 'closed',
                no_response: 'awaiting',
              }
              return {
                ...inv,
                status: statusMap[update.status] ?? inv.status,
                lastActivity: new Date().toISOString().split('T')[0],
                responseSummary: typeof update.response_summary === 'string' ? update.response_summary : inv.responseSummary,
                recommendedAction: typeof update.recommended_action === 'string' ? update.recommended_action : inv.recommendedAction,
              }
            }
            return inv
          }))
        }

        const totalChecked = typeof data.total_checked === 'number' ? data.total_checked : 0
        const summary = typeof data.summary === 'string' ? data.summary : `Checked ${totalChecked} investor(s).`
        addNotification('success', summary)
      } else {
        const errorText = typeof data?.text === 'string' ? data.text : 'Failed to check responses.'
        addNotification('error', errorText)
      }
    } catch {
      addNotification('error', 'Error checking responses.')
    } finally {
      setCheckingResponses(false)
      setActiveAgentId(null)
    }
  }, [investors, sampleMode, addNotification])

  // ─── Outreach Modal Helpers ───────────────────────────────────────────

  const openOutreachModal = useCallback(() => {
    setOutreachStep('form')
    setOutreachDraft(null)
    setShowOutreachModal(true)
  }, [])

  const closeOutreachModal = useCallback(() => {
    setShowOutreachModal(false)
    setOutreachStep('form')
    setOutreachDraft(null)
  }, [])

  // ─── Render ──────────────────────────────────────────────────────────

  const navItems = [
    { key: 'dashboard' as ViewType, label: 'Dashboard', icon: <HiOutlineChartBar className="h-5 w-5" /> },
    { key: 'pipeline' as ViewType, label: 'Pipeline', icon: <HiOutlineTrendingUp className="h-5 w-5" /> },
  ]

  return (
    <PageErrorBoundary>
      <div className="min-h-screen bg-background text-foreground flex">
        {/* Sidebar */}
        <aside className={`flex-shrink-0 border-r border-border bg-card/50 flex flex-col transition-all duration-300 ${sidebarCollapsed ? 'w-16' : 'w-60'}`}>
          <div className="p-4 border-b border-border">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/20 flex items-center justify-center flex-shrink-0">
                <HiOutlineLightningBolt className="h-4 w-4 text-emerald-400" />
              </div>
              {!sidebarCollapsed && (
                <div>
                  <h1 className="text-base font-bold tracking-tight">FundPilot</h1>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-widest">Investor Outreach</p>
                </div>
              )}
            </div>
          </div>

          <nav className="flex-1 p-3 space-y-1">
            {navItems.map(item => (
              <button
                key={item.key}
                onClick={() => setCurrentView(item.key)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${currentView === item.key ? 'bg-emerald-500/15 text-emerald-400' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'}`}
              >
                {item.icon}
                {!sidebarCollapsed && <span>{item.label}</span>}
              </button>
            ))}

            <Separator className="my-3" />

            <button
              onClick={openOutreachModal}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 transition-colors"
            >
              <HiOutlinePlusCircle className="h-5 w-5" />
              {!sidebarCollapsed && <span>New Outreach</span>}
            </button>
          </nav>

          <div className="p-3 border-t border-border">
            <div className={`flex items-center ${sidebarCollapsed ? 'justify-center' : 'justify-between'} px-2`}>
              {!sidebarCollapsed && <Label className="text-xs text-muted-foreground">Sample Data</Label>}
              <Switch checked={sampleMode} onCheckedChange={setSampleMode} />
            </div>
          </div>

          {!sidebarCollapsed && (
            <div className="px-3 pb-3">
              <AgentStatusPanel activeAgentId={activeAgentId} />
            </div>
          )}
        </aside>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto min-h-screen">
          <div className="max-w-6xl mx-auto p-6">
            <NotificationBanner notifications={notifications} onDismiss={dismissNotification} />

            {currentView === 'dashboard' && (
              <DashboardView
                stats={stats}
                investors={displayInvestors}
                onNewOutreach={openOutreachModal}
                onCheckResponses={handleCheckResponses}
                checkingResponses={checkingResponses}
                onViewPipeline={() => setCurrentView('pipeline')}
              />
            )}

            {currentView === 'pipeline' && (
              <PipelineView
                investors={filteredInvestors}
                allInvestors={displayInvestors}
                filter={pipelineFilter}
                onFilterChange={setPipelineFilter}
                expandedRow={expandedRow}
                onToggleRow={setExpandedRow}
                onCheckResponses={handleCheckResponses}
                checkingResponses={checkingResponses}
                onNewOutreach={openOutreachModal}
              />
            )}
          </div>
        </main>

        {/* Outreach Dialog */}
        <Dialog open={showOutreachModal} onOpenChange={(open) => { if (!open) closeOutreachModal() }}>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto bg-card border-border">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                {outreachStep === 'review' && (
                  <button onClick={() => setOutreachStep('form')} className="mr-1 hover:text-emerald-400 transition-colors">
                    <HiOutlineArrowLeft className="h-5 w-5" />
                  </button>
                )}
                {outreachStep === 'form' && 'New Investor Outreach'}
                {outreachStep === 'loading' && 'Generating Outreach'}
                {outreachStep === 'review' && 'Review & Send'}
              </DialogTitle>
              <DialogDescription>
                {outreachStep === 'form' && 'Enter investor and startup details to generate a personalized outreach email.'}
                {outreachStep === 'loading' && 'Our AI agents are researching the investor and crafting your pitch...'}
                {outreachStep === 'review' && 'Review the generated email, edit if needed, then approve and send.'}
              </DialogDescription>
            </DialogHeader>

            {outreachStep === 'form' && (
              <OutreachForm
                formData={outreachForm}
                onChange={setOutreachForm}
                onSubmit={handleGenerateOutreach}
                loading={loading}
              />
            )}

            {outreachStep === 'loading' && (
              <LoadingOverlay message="Researching investor & crafting your pitch..." />
            )}

            {outreachStep === 'review' && outreachDraft && (
              <ReviewScreen
                draft={outreachDraft}
                editSubject={editSubject}
                editBody={editBody}
                onSubjectChange={setEditSubject}
                onBodyChange={setEditBody}
                onSend={handleSendEmail}
                onRegenerate={handleGenerateOutreach}
                onCancel={closeOutreachModal}
                sending={sendingEmail}
                loading={loading}
              />
            )}
          </DialogContent>
        </Dialog>
      </div>
    </PageErrorBoundary>
  )
}
