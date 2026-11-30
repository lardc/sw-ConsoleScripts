include("PrintStatus.js")
MCS_DS_None			= 0
MCS_DS_Fault		= 1

MCS_DS_Ready		= 3
MCS_DS_Halt			= 4
MCS_DS_Homing		= 5
MCS_DS_Movement		= 6

function MCS_Goto_Position(Position)
{
	if (dev.r(96) == MCS_DS_Fault)
	{
		dev.c(3);
		p("Сброшен Fault");
		if(dev.r(96) == MCS_DS_Fault)
			return 0;
	}

	if(dev.r(108) == 1 && dev.r(109) == 1)
	{
		if(dev.r(96) == MCS_DS_Ready)
		{
			dev.wf(64, Position);
			dev.c(101);
		}
		else
			PrintStatus();
	}
	else
		print("Адаптер не зафиксирован");	
}

function MCS_Adapter_Hold()
{
	if (dev.r(96) == MCS_DS_Fault)
	{
		dev.c(3);
		p("Сброшен Fault");
		if(dev.r(96) == MCS_DS_Fault)
			return 0;
	}

	if (dev.r(96) == MCS_DS_None || dev.r(96) == MCS_DS_Ready)
		dev.c(110);
	else
		PrintStatus();
}

function MCS_Adapter_Release()
{
	if(dev.r(96) != MCS_DS_Ready)
	{
		if (dev.r(96) == MCS_DS_Fault)
		{
			dev.c(3);
			p("Сброшен Fault");
			if(dev.r(96) == MCS_DS_Fault)
				return 0;
		}

		if(dev.r(96) == MCS_DS_Halt)
		{
			dev.c(5);
			p("Сброшен Halt");
		}

		if (dev.r(96) == MCS_DS_None || dev.r(96) == MCS_DS_Ready)
			dev.c(109);
		else
			PrintStatus();
	}
}

function MCS_Clamping(ADPT_CASE)
{
	if (dev.r(96) == MCS_DS_Fault)
	{
		dev.c(3);
		p("Сброшен Fault");
		if(dev.r(96) == MCS_DS_Fault)
			return 0;
	}

	dev.c(100);
	while (dev.r(96) != MCS_DS_Ready)

	MCS_Adapter_ID(ADPT_CASE);
	sleep(500);
	dev.c(106);

	if(dev.r(112) == 1)
	{
		if(dev.r(96) == MCS_DS_Ready)
			dev.c(102);
		else
			PrintStatus();
	}
	else
		p("Сверка идентификатора адаптера не пройдена");
}

function MCS_Adapter_Write_ID(ADPT_CASE)
{
	MCS_Adapter_ID(ADPT_CASE);
	sleep(500);

	dev.c(10);
}

function MCS_Adapter_ID(ADPT_CASE)
{
	switch(ADPT_CASE)
	{
		case 2003:
			dev.w(71, 2003);	// ADAPT-MCS-MIFA v.2.0
			dev.w(86, 179);	// Высота зажатия
			dev.w(65, 400);	// Максимальный ток адаптера, А
			dev.w(66, 3500);	// Максимальное напряжение адаптера, В
			break;
		case 2009:
			dev.w(71, 2009);	// ADAPT-MCS-MIXM v.2.0
			dev.w(86, 162);	// Высота зажатия
			dev.w(65, 3600);	// Максимальный ток адаптера, А
			dev.w(66, 7000);	// Максимальное напряжение адаптера, В
			break;
		case 2007:
			dev.w(71, 2007);	// ADAPT-MCS-MISM-DS v.2.0
			dev.w(86, 167);	// Высота зажатия
			dev.w(65, 2400);	// Максимальный ток адаптера, А
			dev.w(66, 3000);	// Максимальное напряжение адаптера, В
			break;
		case 2017: 
			dev.w(71, 2017);	// ADAPT-MCS-MDSM-SD/MISM-CH v.2.0
			dev.w(86, 168);	// Высота зажатия
			dev.w(65, 3000);	// Максимальный ток адаптера, А
			dev.w(66, 4000);	// Максимальное напряжение адаптера, В
			break;
		case 2019: 
			dev.w(71, 2019);	// ADAPT-MCS-MIHM/MISM-SS v.2.0
			dev.w(86, 167);		// Высота зажатия
			dev.w(65, 7200);	// Максимальный ток адаптера, А
			dev.w(66, 6500);	// Максимальное напряжение адаптера, В
			break;
			default:
			print("Некорректный код адаптера");
	}

	dev.wf(85, 1);	// Серийный номер адаптера
	dev.wf(87, 2);	// Версия адаптера
	dev.wf(88, 0);	// Тип устройства
}

function MCS_ADAPTER_READ_ID()
{
	dev.c(11);
	sleep(500);

	print("Код адаптера: " + dev.r(122));
	print("Высота зажатия: " + dev.r(125));
	print("Максимальный ток адаптера, А: " + dev.r(124));
	print("Максимальное напряжение адаптера, А: " + dev.r(123));
	print("Серийный номер адаптера: " + dev.r(121));
	print("Версия адаптера: " + dev.r(120));
}
