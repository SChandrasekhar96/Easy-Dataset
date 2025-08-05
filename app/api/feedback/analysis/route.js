import { NextResponse } from 'next/server';
import { auth } from '@/app/api/auth/[...nextauth]/route';
import feedbackAnalyzer from '@/lib/services/feedbackAnalyzer';

// 获取分析结果
export async function GET(request) {
  try {
    const session = await auth();
    
    // 验证用户是否登录
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: '未授权访问' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get('projectId');
    const type = searchParams.get('type');
    const days = parseInt(searchParams.get('days') || '30');

    // 验证项目ID
    if (!projectId) {
      return NextResponse.json(
        { error: '缺少必填参数: projectId' },
        { status: 400 }
      );
    }

    let result;
    
    // 根据类型获取分析结果
    if (type) {
      // 获取特定类型的详细分析
      result = await feedbackAnalyzer.getTypeAnalysis(projectId, type);
    } else if (searchParams.has('trends')) {
      // 获取趋势数据
      result = await feedbackAnalyzer.getFeedbackTrends(projectId, { days });
    } else {
      // 获取总体分析
      result = await feedbackAnalyzer.analyzeProjectFeedback(projectId);
    }

    return NextResponse.json({
      success: true,
      data: result
    });

  } catch (error) {
    console.error('获取反馈分析时出错:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: error.message || '获取反馈分析时出错',
        details: process.env.NODE_ENV === 'development' ? error.stack : undefined
      },
      { status: 500 }
    );
  }
}

// 手动触发反馈分析
export async function POST(request) {
  try {
    const session = await getServerSession(authOptions);
    
    // 验证用户是否登录且为管理员
    if (!session?.user?.isAdmin) {
      return NextResponse.json(
        { error: '权限不足' },
        { status: 403 }
      );
    }

    const { projectId } = await request.json();
    
    // 验证项目ID
    if (!projectId) {
      return NextResponse.json(
        { error: '缺少必填参数: projectId' },
        { status: 400 }
      );
    }

    // 触发反馈分析
    const feedbackLoop = require('@/lib/services/feedback/loop');
    await feedbackLoop.run(projectId);
    
    return NextResponse.json({
      success: true,
      message: '反馈分析已开始',
      data: { projectId }
    });

  } catch (error) {
    console.error('触发反馈分析时出错:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: error.message || '触发反馈分析时出错',
        details: process.env.NODE_ENV === 'development' ? error.stack : undefined
      },
      { status: 500 }
    );
  }
}
