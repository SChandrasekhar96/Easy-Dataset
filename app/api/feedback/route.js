import { NextResponse } from 'next/server';
import { auth } from '@/app/api/auth/[...nextauth]/route';
import feedbackService from '@/lib/services/feedback/index';

export async function POST(request) {
  try {
    const session = await getServerSession(authOptions);
    
    // 验证用户是否登录
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: '未授权访问' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { projectId, type, referenceId, content, rating, metadata } = body;

    // 验证必填字段
    if (!projectId || !type || !referenceId) {
      return NextResponse.json(
        { error: '缺少必填字段: projectId, type, referenceId' },
        { status: 400 }
      );
    }

    // 提交反馈
    const feedback = await feedbackService.submitFeedback({
      userId: session.user.id,
      projectId,
      type,
      referenceId,
      content,
      rating,
      metadata
    });

    return NextResponse.json({
      success: true,
      data: feedback
    });

  } catch (error) {
    console.error('提交反馈时出错:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: error.message || '提交反馈时出错',
        details: process.env.NODE_ENV === 'development' ? error.stack : undefined
      },
      { status: 500 }
    );
  }
}

export async function GET(request) {
  try {
    const session = await getServerSession(authOptions);
    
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
    const referenceId = searchParams.get('referenceId');
    const limit = parseInt(searchParams.get('limit') || '50');
    const offset = parseInt(searchParams.get('offset') || '0');
    const sortBy = searchParams.get('sortBy') || 'createdAt';
    const sortOrder = searchParams.get('sortOrder') || 'desc';

    // 验证项目ID
    if (!projectId) {
      return NextResponse.json(
        { error: '缺少必填参数: projectId' },
        { status: 400 }
      );
    }

    // 获取反馈列表
    const feedback = await feedbackService.getProjectFeedback(projectId, {
      type,
      referenceId,
      limit,
      offset,
      sortBy,
      sortOrder
    });

    return NextResponse.json({
      success: true,
      data: feedback
    });

  } catch (error) {
    console.error('获取反馈时出错:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: error.message || '获取反馈时出错',
        details: process.env.NODE_ENV === 'development' ? error.stack : undefined
      },
      { status: 500 }
    );
  }
}
