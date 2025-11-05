import { NextResponse } from 'next/server';
import { createTask, updateTaskFull } from '../../utils/taskManager';
import { videoQueue } from '../../utils/queue';

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const files = formData.getAll('files') as File[];

    if (!files || files.length === 0) {
      return NextResponse.json({ error: 'No files provided' }, { status: 400 });
    }

    // 处理每个文件并添加到队列
    const taskIds = await Promise.all(files.map(async (file) => {
      // 创建任务ID
      const taskId = crypto.randomUUID();

      // 读取文件内容到Buffer
      const buffer = Buffer.from(await file.arrayBuffer());
      const fileData = {
        name: file.name,
        type: file.type,
        buffer: buffer.toString('base64'),
        size: file.size
      };

      // 创建任务并保存文件数据
      createTask(taskId);
      updateTaskFull(taskId, { file: fileData });

      // 将任务添加到队列
      await videoQueue.add({ file: fileData, taskId });

      return taskId;
    }));

    // 返回所有任务ID供客户端查询状态
    return NextResponse.json({ taskIds });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json({ error: 'An error occurred' }, { status: 500 });
  }
}